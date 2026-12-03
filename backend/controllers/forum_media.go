package controllers

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"image"
	"image/color"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"

	"github.com/gin-gonic/gin"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	avatarMaxBytes     = 5 << 20
	forumImageMaxBytes = 10 << 20
	maxSourcePixels    = 40_000_000 // guards against decompression bombs
)

func randomToken(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return strconv.FormatInt(time.Now().UnixNano(), 36)
	}
	return hex.EncodeToString(b)
}

// decodeUploadedImage reads at most maxBytes from the form file and decodes it,
// rejecting anything that is not a real JPEG/PNG/GIF/WebP image.
func decodeUploadedImage(c *gin.Context, field string, maxBytes int64) (image.Image, error) {
	fh, err := c.FormFile(field)
	if err != nil {
		return nil, errors.New("No image provided")
	}
	if fh.Size > maxBytes {
		return nil, errors.New("Image is too large (max " + strconv.FormatInt(maxBytes>>20, 10) + " MB)")
	}
	f, err := fh.Open()
	if err != nil {
		return nil, errors.New("Could not read image")
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, maxBytes+1))
	if err != nil || int64(len(data)) > maxBytes {
		return nil, errors.New("Could not read image")
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, errors.New("Unsupported image. Please upload JPG, PNG, GIF or WebP")
	}
	if cfg.Width < 16 || cfg.Height < 16 || cfg.Width*cfg.Height > maxSourcePixels {
		return nil, errors.New("Image dimensions are not supported")
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, errors.New("Unsupported image. Please upload JPG, PNG, GIF or WebP")
	}
	return img, nil
}

// flattenAndScale paints src onto a white canvas of the target size.
func flattenAndScale(src image.Image, srcRect image.Rectangle, w, h int) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(dst, dst.Bounds(), &image.Uniform{C: color.White}, image.Point{}, draw.Src)
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, srcRect, draw.Over, nil)
	return dst
}

func saveJPEG(img image.Image, dir, name string, quality int) error {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	tmp := filepath.Join(dir, "."+name+".tmp")
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if err := jpeg.Encode(f, img, &jpeg.Options{Quality: quality}); err != nil {
		f.Close()
		os.Remove(tmp)
		return err
	}
	if err := f.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, filepath.Join(dir, name))
}

// POST /api/v1/customer/avatar (multipart "file") — square 256px JPEG.
func (fc *ForumController) UploadAvatar(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	src, err := decodeUploadedImage(c, "file", avatarMaxBytes)
	if err != nil {
		forumBadRequest(c, err.Error())
		return
	}
	b := src.Bounds()
	side := b.Dx()
	if b.Dy() < side {
		side = b.Dy()
	}
	crop := image.Rect(b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2, 0, 0)
	crop.Max = crop.Min.Add(image.Pt(side, side))
	out := flattenAndScale(src, crop, 256, 256)

	name := "c" + strconv.FormatUint(uint64(cu.ID), 10) + "-" + randomToken(8) + ".jpg"
	if err := saveJPEG(out, filepath.Join(getUploadRoot(), "avatars"), name, 88); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save avatar"})
		return
	}
	url := "/uploads/avatars/" + name
	old := cu.AvatarURL
	config.GetDB().Model(&cu).Update("avatar_url", url)
	if isAllowedAvatar(cu.ID, old) && filepath.Dir(old) == "/uploads/avatars" {
		_ = os.Remove(filepath.Join(getUploadRoot(), "avatars", filepath.Base(old)))
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Avatar updated", Data: gin.H{"avatar_url": url}})
}

// POST /api/v1/customer/forum/images (multipart "file") — max 1600px JPEG.
func (fc *ForumController) UploadImage(c *gin.Context) {
	if _, ok := loadForumMember(c); !ok {
		return
	}
	src, err := decodeUploadedImage(c, "file", forumImageMaxBytes)
	if err != nil {
		forumBadRequest(c, err.Error())
		return
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	const maxSide = 1600
	if w > maxSide || h > maxSide {
		if w >= h {
			h = h * maxSide / w
			w = maxSide
		} else {
			w = w * maxSide / h
			h = maxSide
		}
	}
	out := flattenAndScale(src, b, w, h)
	month := time.Now().Format("200601")
	name := randomToken(12) + ".jpg"
	if err := saveJPEG(out, filepath.Join(getUploadRoot(), "forum", month), name, 84); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save image"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"url": "/uploads/forum/" + month + "/" + name, "width": w, "height": h}})
}
