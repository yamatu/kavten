import { apiClient } from '@/lib/api';
import { APIResponse, Order, ProductManualSummary } from '@/types';

export interface CustomerAccountStats {
  total_orders: number;
  active_orders: number;
  delivered_orders: number;
  total_spent: number;
  purchased_manuals_count: number;
  total_tickets: number;
  open_tickets: number;
  forum_posts_count: number;
  reviews_count: number;
}

export interface CustomerAccountOverview {
  stats: CustomerAccountStats;
  recent_orders: Order[];
  purchased_manuals: ProductManualSummary[];
}

export interface Customer {
  id: number;
  email: string;
  full_name: string;
  phone?: string;
  company?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  display_name?: string | null;
  avatar_url?: string;
  bio?: string;
  forum_banned?: boolean;
  is_active: boolean;
  is_verified: boolean;
  marketing_opt_in?: boolean;
  marketing_opt_in_at?: string | null;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
}

export interface RegisterRequest {
  email: string;
  email_code?: string;
  password: string;
  full_name?: string;
  display_name?: string;
  phone?: string;
  company?: string;
  marketing_opt_in?: boolean;
}

export interface CommunityProfileRequest {
  display_name: string;
  avatar_url: string;
  bio?: string;
}

export const DEFAULT_AVATARS = Array.from({ length: 8 }, (_, i) => `/images/avatars/default-${i + 1}.svg`);

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  customer: Customer;
}

export interface ProfileUpdateRequest {
  full_name?: string;
  phone?: string;
  company?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  marketing_opt_in?: boolean;
}

export interface ChangePasswordRequest {
  old_password: string;
  new_password: string;
}

export class CustomerService {
  // 注册
  static async register(data: RegisterRequest): Promise<LoginResponse> {
    const response = await apiClient.post<APIResponse<LoginResponse>>(
      '/customer/register',
      data
    );

    if (response.data.success && response.data.data) {
      return response.data.data;
    }

    throw new Error(response.data.message || 'Registration failed');
  }

  // 登录
  static async login(data: LoginRequest): Promise<LoginResponse> {
    const response = await apiClient.post<APIResponse<LoginResponse>>(
      '/customer/login',
      data
    );

    if (response.data.success && response.data.data) {
      return response.data.data;
    }

    throw new Error(response.data.message || 'Login failed');
  }

  // 退出登录（清除服务端 HttpOnly 会话 Cookie）
  static async logout(): Promise<void> {
    await apiClient.post<APIResponse<null>>('/customer/logout');
  }

  // 获取个人资料
  static async getProfile(): Promise<Customer> {
    const response = await apiClient.get<APIResponse<Customer>>(
      '/customer/profile'
    );

    if (response.data.success && response.data.data) {
      return response.data.data;
    }

    throw new Error('Failed to fetch profile');
  }

  // 更新个人资料
  static async updateProfile(data: ProfileUpdateRequest): Promise<Customer> {
    const response = await apiClient.put<APIResponse<Customer>>(
      '/customer/profile',
      data
    );

    if (response.data.success && response.data.data) {
      return response.data.data;
    }

    throw new Error('Failed to update profile');
  }

  // 社区资料（昵称 / 头像 / 简介）
  static async updateCommunityProfile(data: CommunityProfileRequest): Promise<Customer> {
    const response = await apiClient.put<APIResponse<Customer>>('/customer/community-profile', data);
    if (response.data.success && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to save profile');
  }

  // 上传头像（服务端裁成 256x256 JPEG）
  static async uploadAvatar(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const response = await apiClient.post<APIResponse<{ avatar_url: string }>>('/customer/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (response.data.success && response.data.data) {
      return response.data.data.avatar_url;
    }
    throw new Error(response.data.message || 'Upload failed');
  }

  // 昵称是否可用（注册前也能调用）
  static async checkDisplayName(name: string): Promise<{ available: boolean; message?: string }> {
    const response = await apiClient.get<APIResponse<{ available: boolean; message?: string }>>(
      '/customer/display-name/available',
      { params: { name } }
    );
    return response.data.data || { available: false };
  }

  // 修改密码
  static async changePassword(data: ChangePasswordRequest): Promise<void> {
    const response = await apiClient.post<APIResponse<void>>(
      '/customer/change-password',
      data
    );

    if (!response.data.success) {
      throw new Error(response.data.message || 'Failed to change password');
    }
  }

  // 获取个人中心总览（统计 + 近期订单 + 已购官方说明书）
  static async getOverview(): Promise<CustomerAccountOverview> {
    const response = await apiClient.get<APIResponse<CustomerAccountOverview>>('/customer/overview');
    if (response.data.success && response.data.data) {
      return response.data.data;
    }
    return {
      stats: {
        total_orders: 0,
        active_orders: 0,
        delivered_orders: 0,
        total_spent: 0,
        purchased_manuals_count: 0,
        total_tickets: 0,
        open_tickets: 0,
        forum_posts_count: 0,
        reviews_count: 0,
      },
      recent_orders: [],
      purchased_manuals: [],
    };
  }

  // 安全取消本人未支付待付款订单
  static async cancelOrder(orderId: number): Promise<Order> {
    const response = await apiClient.post<APIResponse<Order>>(`/customer/orders/${orderId}/cancel`, {});
    if (response.data.success && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to cancel order');
  }

  // 获取我的订单
  static async getMyOrders(params?: { status?: string }): Promise<Order[]> {
    try {
      const response = await apiClient.get<APIResponse<Order[]>>(
        '/customer/orders',
        { params }
      );

      if (response.data.success && response.data.data) {
        return response.data.data;
      }

      return [];
    } catch (error: unknown) {
      console.error('Failed to fetch customer orders:', error);
      // 如果是401未授权错误，返回空数组（用户未登录）
      if (typeof error === 'object' && error !== null && 'response' in error && (error as { response?: { status?: number } }).response?.status === 401) {
        return [];
      }
      throw error;
    }
  }

  // 获取订单详情
  static async getOrderDetails(orderId: number): Promise<Order> {
    try {
      const response = await apiClient.get<APIResponse<Order>>(
        `/customer/orders/${orderId}`
      );

      if (response.data.success && response.data.data) {
        return response.data.data;
      }

      throw new Error('Order not found');
    } catch (error: unknown) {
      console.error('Failed to fetch order details:', error);
      throw error;
    }
  }
}
