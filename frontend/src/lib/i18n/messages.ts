import type { PublicLocale } from './config';
import { detailedPublicMessages } from './detailedMessages';
import { storeMessages } from './store-messages';
import {
  enMessages as en,
  formatPublicMessage,
  type PublicMessageKey as MessageKey,
  type PublicMessageVariables,
} from './messages-en';

export type { PublicMessageVariables };

type Messages = Partial<Record<MessageKey, string>>;

const translations: Record<Exclude<PublicLocale, 'en'>, Messages> = {
  zh: {
    'header.searchCategories': '搜索分类', 'header.noCategories': '没有匹配的分类',
    'footer.popularBrands': '热门品牌', 'footer.weAccept': '支持付款方式',
    'products.show': '显示', 'products.perPage': '每页产品数量',
    'home.hero.title': 'Kavten 模型发动机与 RC 商店',
    'home.hero.subtitle': '真实可运行的微型发动机、拼装模型与配套备件，全球发货',
    'home.hero.description': '精选汽油/甲醇发动机、斯特林发动机、蒸汽机、RC 遥控车机及 3D 金属拼装模型，支持追踪物流全球配送。',
    'home.hero.primary': '浏览产品', 'home.hero.secondary': '联系我们',
    'language.label': '语言与地区', 'nav.home': '首页', 'nav.products': '产品', 'nav.categories': '分类', 'nav.news': '新闻', 'nav.blog': '博客', 'nav.about': '关于我们', 'nav.contact': '联系我们', 'nav.repair': '选型与支持',
    'header.supply': '微型发动机与 RC 模型 | CISON, ENJOMOR, TOYAN, RETROL | Kavten', 'header.search': '搜索', 'header.searchProducts': '搜索产品...', 'header.viewResults': '查看全部结果', 'header.noProducts': '未找到产品', 'header.login': '登录', 'header.register': '注册', 'header.trackOrder': '订单查询', 'header.myAccount': '我的账户', 'header.myOrders': '我的订单', 'header.supportTickets': '支持工单', 'header.logout': '退出登录', 'header.productCategories': '产品分类',
    'footer.products': '产品', 'footer.services': '服务', 'footer.company': '公司', 'footer.support': '支持', 'footer.partners': '合作伙伴', 'footer.stayUpdated': '获取最新资讯', 'footer.newsletter': '订阅最新款微型发动机、RC 模型及优惠动态。', 'footer.emailPlaceholder': '输入邮箱', 'footer.subscribe': '订阅', 'footer.description': 'Kavten 专注可运行微型发动机、斯特林发动机、蒸汽机、RC 遥控模型、3D 金属拼装及配套备件，全球直发。', 'footer.address': '在线商店 — 全球快递直发', 'footer.hours': '周一至周五：8:00 - 18:00', 'footer.copyright': '版权所有 2026 Kavten。保留所有权利。', 'footer.privacy': '隐私政策', 'footer.terms': '服务条款', 'footer.sitemap': '站点地图', 'footer.allProducts': '全部产品', 'footer.productCategories': '产品分类',
    'home.hero.kicker': '模型发动机商店', 'home.hero.previous': '上一张', 'home.hero.next': '下一张', 'home.hero.goTo': '转到第 {number} 张', 'home.hero.scroll': '向下滚动', 'home.featured.title': '精选模型发动机与套件', 'home.featured.description': '浏览热门发动机模型、金属拼装套件与 RC 车辆。', 'home.featured.viewAll': '查看全部产品', 'home.featured.save': '节省 {percent}%', 'common.inStock': '库存：{count}', 'common.outOfStock': '暂无库存', 'common.addToCart': '加入购物车', 'common.home': '首页', 'common.by': '作者：{name}', 'common.views': '{count} 次浏览', 'common.readTime': '阅读约 {count} 分钟', 'common.backTo': '返回{section}', 'common.cncParts': '模型发动机配件', 'common.learnMore': '了解更多', 'common.contactUs': '联系我们', 'home.stats.title': 'Kavten 模型发动机与 RC 商店', 'home.stats.description': '提供 1,500+ 款微型发动机、斯特林、蒸汽机、RC 车辆与配套备件。', 'home.stats.ctaTitle': '需要选型或配件帮助？', 'home.stats.ctaDescription': '联系团队获取发动机选型、启动调试、配件匹配及全球配送支持。', 'home.stats.contact': '联系团队', 'home.stats.browse': '浏览产品', 'home.workshop.title': '防护打包与全球发运', 'home.workshop.description': '泡沫防护包装、备件核对及全球可追踪快递配送。', 'home.services.title': '模型发动机与备件支持', 'home.services.description': '覆盖模型选型、替换配件与全球配送的支持服务。',
    'products.title': '模型发动机与 RC 配件', 'products.description': '浏览支持全球配送的模型发动机、斯特林模型、RC 车辆与配件。', 'products.search': '搜索产品', 'products.searchPlaceholder': '按名称、SKU 或描述搜索...', 'products.allCategories': '全部分类', 'products.results': '共 {count} 个产品', 'products.noResults': '未找到产品', 'product.notFound': '未找到产品', 'product.notFoundDescription': '您查找的产品不存在。', 'product.back': '返回产品列表', 'product.information': '产品信息', 'product.alternate': '备用型号', 'product.whatsApp': 'WhatsApp 咨询', 'product.buyNow': '立即购买', 'product.payWithPayPal': '使用 PayPal 支付', 'product.brand': '品牌', 'product.partNumber': '型号编号', 'product.warranty': '质保期', 'product.leadTime': '发货时间', 'product.inStock': '有库存', 'product.readyToShip': '可立即发货', 'product.availableToOrder': '可订购', 'product.worldwideShipping': '全球配送', 'product.qualityTested': '已通过质检', 'product.aboutPart': '产品简介', 'product.quickAnswer': '快速说明', 'product.description': '产品描述', 'product.specifications': '技术规格', 'product.details': '产品详情', 'product.category': '分类', 'product.condition': '成色', 'product.origin': '原产国', 'product.certifications': '认证', 'product.compatibility': '兼容性信息', 'product.installation': '组装与使用提示', 'product.maintenance': '保养建议', 'product.downloads': '下载与参考资料', 'product.faq': '常见问题', 'product.reviews': '客户评价', 'product.explore': '浏览更多选项', 'product.browseAll': '浏览全部产品', 'product.moreCategory': '更多{category}', 'product.moreBrand': '更多 {brand} 产品', 'product.related': '相关产品', 'categories.kicker': '分类浏览', 'categories.home': '首页', 'news.title': '店铺动态', 'news.blogTitle': '模型发动机博客', 'news.description': 'Kavten 新品发布与模型发动机资讯。', 'news.blogDescription': '模型发动机组装教程、运行技巧与燃油调试指南。', 'news.kicker': '最新动态', 'news.blogKicker': '玩家指南', 'news.search': '搜索文章...', 'news.noArticles': '未找到文章', 'news.checkBack': '请稍后查看最新内容。', 'news.featured': '推荐文章', 'news.latest': '最新文章', 'news.views': '{count} 次浏览', 'news.results': '共 {count} 条关于“{query}”的结果', 'news.clearSearch': '清除搜索', 'about.title': '关于 Kavten', 'about.kicker': '专注可运行模型发动机与机械套件', 'contact.title': '联系我们', 'contact.kicker': '联系 Kavten', 'contact.description': '对发动机、套件、备件或订单有任何问题，欢迎随时联系我们。',
    'review.basedOn': '基于 {count} 条已验证评价', 'review.basedOnOne': '基于 1 条已验证评价', 'review.none': '暂无评价。登录后即可分享您的使用体验。', 'review.write': '撰写评价', 'review.loginPrompt': '购买或组装过该模型？登录后即可发布评价。', 'review.signIn': '登录后评价', 'review.notPurchased': '请登录后发表评价。', 'review.submitted': '感谢您的评价！审核通过后将会展示。', 'review.pendingExisting': '您的评价正在等待审核。', 'review.approvedExisting': '感谢，您的评价已发布。', 'review.rejectedExisting': '您之前的评价未通过审核，可以修改后重新提交。', 'review.rating': '您的评分', 'review.name': '显示名称', 'review.title': '标题（可选）', 'review.content': '评价内容', 'review.contentPlaceholder': '组装手感、做工或运行表现如何？', 'review.submit': '提交评价', 'review.submitting': '提交中...', 'review.selectRating': '请选择评分', 'review.contentTooShort': '评价内容至少 10 个字符', 'review.captchaRequired': '请先完成人机验证', 'review.captchaLoadFailed': '人机验证加载失败，请刷新页面重试。', 'review.failed': '评价提交失败，请重试。', 'review.verifiedBuyer': '已购买', 'review.stars': '{count} 星（满分 5 星）', 'review.showMore': '查看更多评价', 'review.moderationNote': '所有评价经审核后展示。', 'review.reviewsLink': '{count} 条评价', 'review.purchasedIn': '购买订单 {number}', 'review.via': '来自{source}的反馈', 'review.source.email': '邮件', 'review.source.ebay': 'eBay', 'review.source.whatsapp': 'WhatsApp', 'review.source.phone': '电话', 'review.source.offline': '线下订单', 'review.source.other': '其他渠道',
    'header.cart': '购物车', 'header.openMenu': '打开菜单', 'header.closeMenu': '关闭菜单', 'header.primaryNavigation': '主导航', 'header.mobileNavigation': '移动端导航',
    'common.lastUpdated': '最后更新：{date}',
    'common.loading': '加载中...', 'common.loadError': '产品加载失败',
    'common.tryAgain': '请稍后重试。', 'common.viewDetails': '查看详情',
    'about.subtitle': '可运行微型发动机、RC 车辆与机械拼装模型商店',
    'about.profile': '商店简介', 'about.warehouse': '防护打包与发货', 'about.services': '玩家支持',
    'about.experience': '覆盖 15+ 模型发动机品牌', 'about.sales': '选型咨询', 'about.testing': '发货前核对',
    'about.maintenance': '配件匹配', 'about.years': '专注经验', 'about.topSupplier': '经营品牌',
    'about.workshop': '在售商品', 'about.employees': '产品分类', 'about.items': '常备现货', 'about.parcels': '全球物流追踪',
    'contact.getInTouch': '联系方式', 'contact.address': '发货与支持', 'contact.phone': '电话', 'contact.email': '邮箱',
    'contact.hours': '服务时间', 'contact.facility': '履约方式', 'contact.serviceArea': '配送范围',
    'contact.sendTitle': '发送消息', 'contact.fullName': '姓名', 'contact.emailAddress': '邮箱地址',
    'contact.company': '公司名称', 'contact.phoneNumber': '电话号码', 'contact.inquiryType': '咨询类型',
    'contact.subject': '主题', 'contact.message': '消息内容', 'contact.send': '发送消息', 'contact.sending': '正在发送...',
    'contact.general': '一般咨询', 'contact.parts': '配件匹配', 'contact.repair': '装机/调试帮助',
    'contact.support': '技术支持', 'contact.quote': '批量咨询',
    'contact.success': '感谢您的留言！我们会尽快回复。', 'contact.error': '消息发送失败，请检查网络连接。',
    'faq.title': '常见问题', 'faq.kicker': '帮助中心', 'faq.description': '查看关于模型发动机、拼装套件、物流运输、退换货与付款方式的常见问题。',
    'faq.more': '还有其他问题？', 'faq.moreDescription': '我们的团队可为您解答发动机选型、配件兼容、燃油配比及物流查询问题。',
    'faq.email': '邮件咨询', 'docs.title': '文档中心', 'docs.comingSoon': '技术文档即将上线。',
    'footer.since': '始于 2019 年',
    'header.hub': 'Kavten', 'header.automationSupply': '模型发动机与 RC',
    'products.searching': '正在搜索“{query}”...', 'products.showing': '显示 {shown} 个，共 {total} 个产品',
    'products.filtered': '已筛选', 'products.forQuery': '关键词“{query}”',
    'products.gridView': '网格视图', 'products.listView': '列表视图', 'products.contactForQuote': '联系询价',
    'product.contactForQuote': '联系询价', 'product.quotePriceHint': '请通过 WhatsApp 或邮箱获取最新价格与交期。', 'product.emailForQuote': '邮件询价',
    'products.sortNameAsc': '名称（A-Z）', 'products.sortNameDesc': '名称（Z-A）',
    'products.sortPriceAsc': '价格：从低到高', 'products.sortPriceDesc': '价格：从高到低',
    'products.sortNewest': '最新上架', 'products.sortStock': '库存：从高到低',
    'products.sortFeatured': '精选优先', 'products.clearFilters': '清除全部筛选',
    'products.pageOf': '第 {page} 页，共 {total} 页',
    'filters.title': '筛选条件', 'filters.clearAll': '全部清除', 'filters.priceRange': '价格范围',
    'filters.minPrice': '最低价格', 'filters.maxPrice': '最高价格', 'filters.priceHint': '输入价格范围筛选产品',
    'filters.active': '当前筛选：', 'filters.searchValue': '搜索：“{query}”',
    'filters.categoryValue': '分类：{category}', 'filters.unknown': '未知', 'filters.noMax': '不限上限',
    'about.profileDescription': 'Kavten 专注可运行微型发动机、斯特林与蒸汽模型、RC 车辆、3D 金属拼装及配套备件，提供全球追踪直发服务。',
    'about.warehouseDescription': '每一款发动机、玻璃气缸和金属套件均采用泡沫防震与出口级包装，保障跨国运输安全。',
    'about.servicesDescription': '团队协助玩家挑选适合的 KIT 或 RTR 型号，匹配兼容备件并解答燃油、点火与装机问题。',
    'about.salesDescription': '协助对比套件版本差异、核对配件编号并解答下单咨询。',
    'about.testingDescription': '发货前核对包装清单与配件完整性，确保随附工具与说明书齐全。',
    'about.maintenanceDescription': '一站式提供启动器、离合器、化油器、垫片及点火模块等常用易损件。',
    'about.experienceDescription': '从入门级桌面斯特林礼品到多缸 V8/V12 模型，我们为您协调备件与全球快递交付。',
    'about.trustedPartner': '深受模型玩家信赖', 'about.trustedDescription': '可运行的机械之美，全球直发',
    'contact.fastResponse': '快速响应', 'contact.fastResponseDescription': '团队会及时回复选型、配件及订单咨询。',
    'contact.largeInventory': '品类齐全', 'contact.largeInventoryDescription': '超过 1,500 款模型发动机、拼装套件与配套备件一站选购。',
    'contact.globalShipping': '全球运输', 'contact.globalShippingDescription': '提供防护打包及全球追踪快递配送。',
    'contact.loading': '加载中...',
    'contact.whyChoose': '为什么选择 Kavten？',
    'order.kicker': '物流状态', 'order.trackTitle': '查询订单',
    'order.trackDescription': '输入确认邮件中的订单号，查看当前处理、运输及送达状态。',
    'order.enterNumber': '请输入订单号', 'order.trackAction': '查询订单',
    'order.numberHint': '订单号可在购买后发送给您的确认邮件中找到。',
    'order.loadingDetails': '正在加载订单详情...', 'order.notFound': '未找到订单',
    'order.notFoundDescription': '未找到您输入的订单号。', 'order.loadError': '订单详情加载失败',
    'order.backHome': '返回首页', 'order.placedOn': '下单日期：{date}', 'order.progress': '订单进度',
    'order.currentStatus': '当前状态', 'order.details': '订单详情', 'order.number': '订单号',
    'order.status': '订单状态', 'order.paymentStatus': '付款状态', 'order.totalAmount': '订单总额',
    'order.paymentMethod': '付款方式', 'order.tracking': '物流追踪', 'order.carrier': '承运商',
    'order.customerInfo': '客户信息', 'order.name': '姓名', 'order.email': '邮箱', 'order.phone': '电话',
    'order.shippingAddress': '收货地址', 'order.items': '订单商品', 'order.product': '产品',
    'order.quantity': '数量', 'order.each': '每件', 'order.notes': '订单备注',
    'status.pending': '订单已提交', 'status.confirmed': '已确认', 'status.processing': '处理中',
    'status.shipped': '已发货', 'status.delivered': '已送达', 'status.cancelled': '已取消',
    'payment.pending': '待付款', 'payment.paid': '已付款', 'payment.failed': '付款失败', 'payment.refund_pending': '退款处理中', 'payment.partially_refunded': '部分退款', 'payment.refunded': '已退款',
    'product.searchCountry': '搜索或选择国家...', 'product.noCountries': '未找到国家', 'product.free': '免费',
  },
  es: {
    'language.label': 'Idioma y región', 'nav.home': 'Inicio', 'nav.products': 'Productos', 'nav.categories': 'Categorías', 'nav.news': 'Noticias', 'nav.blog': 'Blog', 'nav.about': 'Nosotros', 'nav.contact': 'Contacto', 'header.search': 'Buscar', 'header.searchProducts': 'Buscar productos...', 'header.login': 'Iniciar sesión', 'header.register': 'Registrarse', 'header.trackOrder': 'Rastrear pedido', 'footer.products': 'Productos', 'footer.services': 'Servicios', 'footer.company': 'Empresa', 'footer.support': 'Soporte', 'footer.partners': 'Socios', 'footer.stayUpdated': 'Mantente informado', 'footer.subscribe': 'Suscribirse', 'home.featured.viewAll': 'Ver todos los productos', 'common.inStock': 'En stock: {count}', 'common.outOfStock': 'Agotado', 'common.addToCart': 'Añadir al carrito', 'products.search': 'Buscar productos', 'products.noResults': 'No se encontraron productos', 'news.title': 'Noticias', 'news.search': 'Buscar artículos...', 'news.noArticles': 'No se encontraron artículos', 'about.title': 'Acerca de Kavten', 'contact.title': 'Contáctenos',
  },
  de: {
    'language.label': 'Sprache und Region', 'nav.home': 'Startseite', 'nav.products': 'Produkte', 'nav.categories': 'Kategorien', 'nav.news': 'Neuigkeiten', 'nav.blog': 'Blog', 'nav.about': 'Über uns', 'nav.contact': 'Kontakt', 'header.search': 'Suchen', 'header.searchProducts': 'Produkte suchen...', 'header.login': 'Anmelden', 'header.register': 'Registrieren', 'header.trackOrder': 'Bestellung verfolgen', 'footer.products': 'Produkte', 'footer.services': 'Leistungen', 'footer.company': 'Unternehmen', 'footer.support': 'Support', 'footer.partners': 'Partner', 'footer.stayUpdated': 'Aktuell bleiben', 'footer.subscribe': 'Abonnieren', 'home.featured.viewAll': 'Alle Produkte ansehen', 'common.inStock': 'Auf Lager: {count}', 'common.outOfStock': 'Nicht auf Lager', 'common.addToCart': 'In den Warenkorb', 'products.search': 'Produkte suchen', 'products.noResults': 'Keine Produkte gefunden', 'news.title': 'Neuigkeiten', 'news.search': 'Artikel suchen...', 'news.noArticles': 'Keine Artikel gefunden', 'about.title': 'Über Kavten', 'contact.title': 'Kontakt',
  },
  fr: {
    'language.label': 'Langue et région', 'nav.home': 'Accueil', 'nav.products': 'Produits', 'nav.categories': 'Catégories', 'nav.news': 'Actualités', 'nav.blog': 'Blog', 'nav.about': 'À propos', 'nav.contact': 'Contact', 'header.search': 'Rechercher', 'header.searchProducts': 'Rechercher des produits...', 'header.login': 'Connexion', 'header.register': "S'inscrire", 'header.trackOrder': 'Suivre la commande', 'footer.products': 'Produits', 'footer.services': 'Services', 'footer.company': 'Entreprise', 'footer.support': 'Assistance', 'footer.partners': 'Partenaires', 'footer.stayUpdated': 'Restez informé', 'footer.subscribe': "S'abonner", 'home.featured.viewAll': 'Voir tous les produits', 'common.inStock': 'En stock : {count}', 'common.outOfStock': 'Rupture de stock', 'common.addToCart': 'Ajouter au panier', 'products.search': 'Rechercher des produits', 'products.noResults': 'Aucun produit trouvé', 'news.title': 'Actualités', 'news.search': 'Rechercher des articles...', 'news.noArticles': 'Aucun article trouvé', 'about.title': 'À propos de Kavten', 'contact.title': 'Nous contacter',
  },
  it: {
    'language.label': 'Lingua e regione', 'nav.home': 'Home', 'nav.products': 'Prodotti', 'nav.categories': 'Categorie', 'nav.news': 'Notizie', 'nav.blog': 'Blog', 'nav.about': 'Chi siamo', 'nav.contact': 'Contatti', 'header.search': 'Cerca', 'header.searchProducts': 'Cerca prodotti...', 'header.login': 'Accedi', 'header.register': 'Registrati', 'header.trackOrder': 'Traccia ordine', 'footer.products': 'Prodotti', 'footer.services': 'Servizi', 'footer.company': 'Azienda', 'footer.support': 'Supporto', 'footer.partners': 'Partner', 'footer.stayUpdated': 'Resta aggiornato', 'footer.subscribe': 'Iscriviti', 'home.featured.viewAll': 'Vedi tutti i prodotti', 'common.inStock': 'Disponibili: {count}', 'common.outOfStock': 'Esaurito', 'common.addToCart': 'Aggiungi al carrello', 'products.search': 'Cerca prodotti', 'products.noResults': 'Nessun prodotto trovato', 'news.title': 'Notizie', 'news.search': 'Cerca articoli...', 'news.noArticles': 'Nessun articolo trovato', 'about.title': 'Chi è Kavten', 'contact.title': 'Contatti',
  },
  pt: {
    'language.label': 'Idioma e região', 'nav.home': 'Início', 'nav.products': 'Produtos', 'nav.categories': 'Categorias', 'nav.news': 'Notícias', 'nav.blog': 'Blog', 'nav.about': 'Sobre', 'nav.contact': 'Contato', 'header.search': 'Pesquisar', 'header.searchProducts': 'Pesquisar produtos...', 'header.login': 'Entrar', 'header.register': 'Cadastrar', 'header.trackOrder': 'Rastrear pedido', 'footer.products': 'Produtos', 'footer.services': 'Serviços', 'footer.company': 'Empresa', 'footer.support': 'Suporte', 'footer.partners': 'Parceiros', 'footer.stayUpdated': 'Receba novidades', 'footer.subscribe': 'Assinar', 'home.featured.viewAll': 'Ver todos os produtos', 'common.inStock': 'Em estoque: {count}', 'common.outOfStock': 'Sem estoque', 'common.addToCart': 'Adicionar ao carrinho', 'products.search': 'Pesquisar produtos', 'products.noResults': 'Nenhum produto encontrado', 'news.title': 'Notícias', 'news.search': 'Pesquisar artigos...', 'news.noArticles': 'Nenhum artigo encontrado', 'about.title': 'Sobre a Kavten', 'contact.title': 'Entre em contato',
  },
  ja: {
    'language.label': '言語と地域', 'nav.home': 'ホーム', 'nav.products': '製品', 'nav.categories': 'カテゴリー', 'nav.news': 'ニュース', 'nav.blog': 'ブログ', 'nav.about': '会社情報', 'nav.contact': 'お問い合わせ', 'header.search': '検索', 'header.searchProducts': '製品を検索...', 'header.login': 'ログイン', 'header.register': '登録', 'header.trackOrder': '注文追跡', 'footer.products': '製品', 'footer.services': 'サービス', 'footer.company': '会社', 'footer.support': 'サポート', 'footer.partners': 'パートナー', 'footer.stayUpdated': '最新情報', 'footer.subscribe': '購読', 'home.featured.viewAll': 'すべての製品を見る', 'common.inStock': '在庫：{count}', 'common.outOfStock': '在庫切れ', 'common.addToCart': 'カートに追加', 'products.search': '製品を検索', 'products.noResults': '製品が見つかりません', 'news.title': 'ニュース', 'news.search': '記事を検索...', 'news.noArticles': '記事が見つかりません', 'about.title': 'Kavtenについて', 'contact.title': 'お問い合わせ',
  },
  ko: {
    'language.label': '언어 및 지역', 'nav.home': '홈', 'nav.products': '제품', 'nav.categories': '카테고리', 'nav.news': '뉴스', 'nav.blog': '블로그', 'nav.about': '회사 소개', 'nav.contact': '문의', 'header.search': '검색', 'header.searchProducts': '제품 검색...', 'header.login': '로그인', 'header.register': '회원가입', 'header.trackOrder': '주문 조회', 'footer.products': '제품', 'footer.services': '서비스', 'footer.company': '회사', 'footer.support': '지원', 'footer.partners': '파트너', 'footer.stayUpdated': '최신 소식', 'footer.subscribe': '구독', 'home.featured.viewAll': '전체 제품 보기', 'common.inStock': '재고: {count}', 'common.outOfStock': '품절', 'common.addToCart': '장바구니 담기', 'products.search': '제품 검색', 'products.noResults': '제품이 없습니다', 'news.title': '뉴스', 'news.search': '기사 검색...', 'news.noArticles': '기사가 없습니다', 'about.title': 'Kavten 소개', 'contact.title': '문의하기',
  },
  ru: {
    'language.label': 'Язык и регион', 'nav.home': 'Главная', 'nav.products': 'Продукция', 'nav.categories': 'Категории', 'nav.news': 'Новости', 'nav.blog': 'Блог', 'nav.about': 'О компании', 'nav.contact': 'Контакты', 'header.search': 'Поиск', 'header.searchProducts': 'Поиск продукции...', 'header.login': 'Войти', 'header.register': 'Регистрация', 'header.trackOrder': 'Отследить заказ', 'footer.products': 'Продукция', 'footer.services': 'Услуги', 'footer.company': 'Компания', 'footer.support': 'Поддержка', 'footer.partners': 'Партнёры', 'footer.stayUpdated': 'Новости', 'footer.subscribe': 'Подписаться', 'home.featured.viewAll': 'Все товары', 'common.inStock': 'В наличии: {count}', 'common.outOfStock': 'Нет в наличии', 'common.addToCart': 'В корзину', 'products.search': 'Поиск продукции', 'products.noResults': 'Товары не найдены', 'news.title': 'Новости', 'news.search': 'Поиск статей...', 'news.noArticles': 'Статьи не найдены', 'about.title': 'О Kavten', 'contact.title': 'Связаться с нами',
  },
  ar: {
    'language.label': 'اللغة والمنطقة', 'nav.home': 'الرئيسية', 'nav.products': 'المنتجات', 'nav.categories': 'الفئات', 'nav.news': 'الأخبار', 'nav.blog': 'المدونة', 'nav.about': 'من نحن', 'nav.contact': 'اتصل بنا', 'header.search': 'بحث', 'header.searchProducts': 'البحث عن المنتجات...', 'header.login': 'تسجيل الدخول', 'header.register': 'إنشاء حساب', 'header.trackOrder': 'تتبع الطلب', 'footer.products': 'المنتجات', 'footer.services': 'الخدمات', 'footer.company': 'الشركة', 'footer.support': 'الدعم', 'footer.partners': 'الشركاء', 'footer.stayUpdated': 'ابق على اطلاع', 'footer.subscribe': 'اشتراك', 'home.featured.viewAll': 'عرض جميع المنتجات', 'common.inStock': 'متوفر: {count}', 'common.outOfStock': 'غير متوفر', 'common.addToCart': 'أضف إلى السلة', 'products.search': 'البحث عن المنتجات', 'products.noResults': 'لم يتم العثور على منتجات', 'news.title': 'الأخبار', 'news.search': 'البحث في المقالات...', 'news.noArticles': 'لم يتم العثور على مقالات', 'about.title': 'عن Kavten', 'contact.title': 'اتصل بنا',
  },
};

export function translatePublicMessage(locale: PublicLocale, key: string, variables?: PublicMessageVariables): string {
  const detailedMessage = locale !== 'en' && locale !== 'zh'
    ? detailedPublicMessages[locale]?.[key]
    : undefined;
  const message = storeMessages[locale]?.[key] || (locale === 'en'
    ? en[key as MessageKey]
    : detailedMessage || translations[locale]?.[key as MessageKey])
    || en[key as MessageKey]
    || storeMessages.en[key]
    || key;
  return formatPublicMessage(message, variables);
}

// Non-English strings for one locale, in the same precedence as
// translatePublicMessage. The client provider receives only this map (from the
// server layout) instead of bundling every language.
export function getPublicMessageOverrides(locale: PublicLocale): Record<string, string> | null {
  if (locale === 'en') return storeMessages.en;
  const detailed = locale !== 'zh' ? detailedPublicMessages[locale] : undefined;
  const merged: Record<string, string> = {};
  for (const source of [translations[locale], detailed, storeMessages[locale]]) {
    for (const [key, value] of Object.entries(source || {})) {
      if (value) merged[key] = value;
    }
  }
  // Storefront keys without a translation yet fall back to English instead
  // of showing the raw key.
  for (const [key, value] of Object.entries(storeMessages.en)) {
    if (!merged[key]) merged[key] = value;
  }
  return merged;
}
