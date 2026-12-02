import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { skip } from 'rxjs';
import { AuthService } from './services/auth.service';
import { StoreService } from './services/store.service';
import { CategoryService } from './services/category.service';
import { ProductService } from './services/product.service';
import { DeviceService, Device } from './services/device.service';
import { UserProfile, Store, Category, Product } from './models/app.models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  isLoggedIn = false;
  authView: 'login' | 'register' | 'activate' | 'forgot' | 'reset' = 'login';

  // Navigation: Dashboard vs Inside Store
  currentTab: 'dashboard' | 'stores' | 'products' | 'map' | 'categories' | 'devices' | 'profile' = 'dashboard';

  // Devices context
  showDeviceModal = false;
  deviceFormMode: 'create' | 'edit' = 'create';
  editingDeviceId = 0;
  deviceFormData = {
    name: '',
    deviceCode: '',
    type: 'CountingSensor',
    isOnline: true
  };
  deviceTypes = [
    { value: 'CountingSensor', label: 'مستشعرات العدّ (Counting Sensor)' },
    { value: 'SmartCamera', label: 'كاميرات ذكية (Camera)' },
    { value: 'RaspberryPi', label: 'راسبيري باي (Raspberry Pi)' },
    { value: 'ESP', label: 'وحدة ESP (ESP32 / ESP8266)' }
  ];

  luxuryCategoryColors = [
    '#2C4C5E', // Slate Teal (Dairy)
    '#7D332C', // Terracotta (Meats)
    '#32573E', // Sage Forest (Produce)
    '#805928', // Warm Amber (Bakery)
    '#4A3654', // Muted Royal Plum (Beverages)
    '#275252', // Dusty Slate Cyan (Detergents)
    '#5C2D44', // Berry Wine (Dry Grocery)
    '#3D5066'  // Steel Slate
  ];

  perimeterSlots = [
    { x: 22, y: 16 }, // Top Left (e.g. Dairy)
    { x: 50, y: 16 }, // Top Center (e.g. Meat)
    { x: 78, y: 16 }, // Top Right (e.g. Produce)
    { x: 22, y: 48 }, // Center Left (e.g. Bakery)
    { x: 78, y: 48 }, // Center Right (e.g. Beverages)
    { x: 22, y: 78 }, // Bottom Left (e.g. Cleaning)
    { x: 78, y: 78 }, // Bottom Right (e.g. Dry Groceries)
    { x: 50, y: 48 }  // Center Core
  ];

  // Map category products list
  categoryMapProducts: Product[] = [];
  selectedMapFilterSubCategoryId: number | null = null;
  isLoadingMapProductsList = false;

  // Stores context
  stores: Store[] = [];
  selectedStore: Store | null = null;
  isLoadingStores = false;

  // Alerts
  alertMessage = '';
  alertType: 'success' | 'danger' | 'info' = 'info';
  private alertTimeoutId: any = null;

  // Auth Forms
  loginEmail = '';
  loginPassword = '';
  regFullName = '';
  regStoreName = '';
  regEmail = '';
  regPassword = '';
  actEmail = '';
  actCode = '';
  forgotEmail = '';
  forgotCode = '';
  forgotNewPassword = '';
  forgotConfirmPassword = '';
  isSendingResetCode = false;
  isResettingPassword = false;

  // Get dynamic merchant display name
  get merchantDisplayName(): string {
    if (this.profile) {
      const full = `${this.profile.firstName || ''} ${this.profile.lastName || ''}`.trim();
      if (full) return full;
      if (this.profile.userName) return this.profile.userName;
      if (this.profile.email) return this.profile.email;
    }
    return '';
  }

  get merchantInitial(): string {
    const name = this.merchantDisplayName || this.profile?.email || '';
    return name && name.length > 0 ? name.charAt(0).toUpperCase() : '';
  }

  // Profile
  profile: UserProfile | null = null;
  profileSubView: 'overview' | 'edit' | 'change-password' | 'forgot-password' | 'delete-account' = 'overview';
  confirmDeactivateAccount = false;
  isDeactivatingAccount = false;
  editProfileData: any = {
    firstName: '',
    lastName: '',
    phoneNumber: '',
    address: { street: '', city: '', state: '', zipCode: '', country: '', government: '' }
  };

  // Change Password with OTP in Profile
  changePasswordCode = '';
  changePasswordOld = '';
  changePasswordNew = '';
  changePasswordConfirm = '';
  isSendingChangePasswordCode = false;
  isVerifyingChangePassword = false;
  changePasswordCodeSent = false;

  // Forgot / Reset Password with OTP in Profile
  profileResetCode = '';
  profileResetNew = '';
  profileResetConfirm = '';
  isSendingProfileResetCode = false;
  isVerifyingProfileReset = false;
  profileResetCodeSent = false;

  // Change Password in Profile (direct fallback)
  currentPassword = '';
  newPassword = '';
  confirmNewPassword = '';
  isChangingPassword = false;

  // Store Modal
  showStoreModal = false;
  storeFormMode: 'create' | 'edit' = 'create';
  storeFormData = { id: 0, name: '', address: '', city: '', isActive: true };

  // Categories & Map
  categories: Category[] = [];
  selectedCategoryForMap: Category | null = null;
  selectedSubCategoryForMap: Category | null = null;
  isLoadingCategories = false;
  expandedCategoryIds = new Set<number>();

  toggleCategoryAccordion(catId: number, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    if (this.expandedCategoryIds.has(catId)) {
      this.expandedCategoryIds.delete(catId);
    } else {
      this.expandedCategoryIds.add(catId);
    }
    this.cdr.detectChanges();
  }

  isCategoryExpanded(catId: number): boolean {
    return this.expandedCategoryIds.has(catId);
  }

  // Drag and Drop & Interactive Map coordinates
  entrancePosition = { x: 50, y: 88 }; // percentage % on canvas
  draggingItem: { type: 'beacon' | 'category' | 'subcategory'; id?: number; offsetX: number; offsetY: number } | null = null;
  categoryPositions: { [id: number]: { x: number; y: number } } = {};

  // Category Modal
  showCategoryModal = false;
  categoryFormMode: 'create' | 'edit' = 'create';
  categoryFormData = {
    id: 0,
    name: '',
    description: '',
    parentCategoryId: null as number | null,
    gridX: 0,
    gridY: 0,
    width: 1,
    height: 1,
    colorHex: '#B08D57',
    isVisible: true
  };

  // Category Products Modal (Interactive View for Map & Table)
  showCategoryProductsModal = false;
  modalCategory: Category | null = null;
  modalProducts: Product[] = [];
  isLoadingModalProducts = false;
  dragMoved = false;

  // Delete Category Modal
  showDeleteCatModal = false;
  deletingCategory: Category | null = null;
  deleteProductsChoice = false;

  // Products
  products: Product[] = [];
  isLoadingProducts = false;
  productSearchBarcode = '';
  productFilterCategory: number | null = null;

  // Product Modal
  showProductModal = false;
  productFormMode: 'create' | 'edit' = 'create';
  productFormData = {
    id: 0,
    name: '',
    description: '',
    barcode: '',
    price: 0,
    stock: 0,
    categoryId: null as number | null,
    isVisible: true
  };

  devices: Device[] = [];
  isLoadingDevices = false;
  isSavingMapLayout = false;

  constructor(
    private authService: AuthService,
    private storeService: StoreService,
    private categoryService: CategoryService,
    private productService: ProductService,
    private deviceService: DeviceService,
    private cdr: ChangeDetectorRef,
    private location: Location
  ) { }

  ngOnInit() {
    // 1. Sync URL hash with browser navigation (Back / Forward buttons)
    this.initHistoryRouting();

    // 2. Listen to subsequent auth state changes (e.g. token expiration, 401 logout, or login)
    this.authService.authState$.pipe(skip(1)).subscribe(isAuth => {
      this.isLoggedIn = isAuth;
      if (!isAuth) {
        this.profile = null;
        this.stores = [];
        this.selectedStore = null;
        this.categories = [];
        this.products = [];
        this.currentTab = 'dashboard';
        this.authView = 'login';
      }
      this.cdr.detectChanges();
    });

    if (this.authService.hasValidCredentials()) {
      if (this.authService.isAccessTokenValid()) {
        this.isLoggedIn = true;
        this.loadProfile();
        this.loadStores();
      } else {
        this.authService.refreshToken().subscribe({
          next: (res) => {
            if (res.isSuccess && res.data) {
              this.isLoggedIn = true;
              this.loadProfile();
              this.loadStores();
              this.cdr.detectChanges();
            } else {
              this.authService.logout(false);
            }
          },
          error: () => this.authService.logout(false)
        });
      }
    } else if (localStorage.getItem('sr_owner_token') || localStorage.getItem('sr_owner_refresh')) {
      this.authService.logout(false);
    }
  }

  private initHistoryRouting() {
    const hash = window.location.hash.replace('#', '');
    if (hash && ['dashboard', 'stores', 'products', 'map', 'categories', 'devices', 'profile'].includes(hash)) {
      this.currentTab = hash as any;
    }

    // Listen to popstate (Browser Back / Forward buttons)
    window.addEventListener('popstate', () => {
      const currentHash = window.location.hash.replace('#', '') || 'dashboard';
      if (['dashboard', 'stores', 'products', 'map', 'categories', 'devices', 'profile'].includes(currentHash)) {
        this.currentTab = currentHash as any;
        this.cdr.detectChanges();
      }
    });
  }

  setTab(tab: 'dashboard' | 'stores' | 'products' | 'map' | 'categories' | 'devices' | 'profile') {
    this.currentTab = tab;
    this.dismissAlert();
    if (tab === 'devices') {
      this.loadDevices();
    }
    // Push state so back button works without page reload
    window.history.pushState(null, '', `#${tab}`);
    this.cdr.detectChanges();
  }

  switchAuthView(view: 'login' | 'register' | 'activate' | 'forgot' | 'reset') {
    this.dismissAlert();
    this.authView = view;
    this.cdr.detectChanges();
  }

  hasOpenModal(): boolean {
    return (
      this.showStoreModal ||
      this.showCategoryModal ||
      this.showProductModal ||
      this.showDeleteCatModal ||
      this.showCategoryProductsModal ||
      this.showDeviceModal
    );
  }

  dismissAlert() {
    if (this.alertTimeoutId) {
      clearTimeout(this.alertTimeoutId);
      this.alertTimeoutId = null;
    }
    if (this.alertMessage) {
      this.alertMessage = '';
      this.cdr.detectChanges();
    }
  }

  toArabicDigits(val: number | string | undefined | null): string {
    if (val === undefined || val === null || val === '') return '٠';
    return String(val).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
  }

  get allCategoriesFlat(): { id: number; name: string; isSub: boolean }[] {
    const list: { id: number; name: string; isSub: boolean }[] = [];
    for (const c of this.categories) {
      list.push({ id: c.id, name: c.name, isSub: false });
      if (c.subCategories?.length) {
        for (const s of c.subCategories) {
          list.push({ id: s.id, name: s.name, isSub: true });
        }
      }
    }
    return list;
  }

  showAlert(msg: string, type: 'success' | 'danger' | 'info' = 'info') {
    if (this.alertTimeoutId) {
      clearTimeout(this.alertTimeoutId);
    }
    this.alertMessage = msg;
    this.alertType = type;
    this.cdr.detectChanges();
    this.alertTimeoutId = setTimeout(() => {
      this.alertMessage = '';
      this.alertTimeoutId = null;
      this.cdr.detectChanges();
    }, 6000);
  }

  private localizeMessageText(rawText: string, fallback: string): string {
    const text = (rawText || '').trim();
    if (!text) return fallback;

    const lower = text.toLowerCase();

    if (/user already exists|email is already|already taken|duplicateemail|duplicateusername/.test(lower)) {
      return 'هذا البريد الإلكتروني مسجّل بالفعل. يمكنك تسجيل الدخول أو استعادة كلمة المرور.';
    }
    if (/email or password is incorrect|invalid login|wrong password/.test(lower)) {
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    }
    if (/no account found|user not found/.test(lower)) {
      return 'لا يوجد حساب مسجّل بهذا البريد الإلكتروني.';
    }
    if (/account already activated/.test(lower)) {
      return 'هذا الحساب مفعّل بالفعل، يمكنك تسجيل الدخول مباشرة.';
    }
    if (/you must activate|account is not active|activate it first/.test(lower)) {
      return 'يجب تفعيل الحساب أولاً عبر إدخال رمز التحقق المرسل لبريدك.';
    }
    if (/deactivated/.test(lower)) {
      const daysMatch = text.match(/(\d+)\s*-?\s*day/i);
      const daysText = daysMatch ? `${daysMatch[1]} يوماً` : 'فترة السماح المحددة';
      if (/account deactivated successfully/i.test(lower)) {
        return `تم تعطيل الحساب بنجاح. لديك مهلة ${daysText} لاستعادته قبل حذفه نهائياً.`;
      }
      return `هذا الحساب معطّل حالياً. لديك مهلة ${daysText} لاستعادته عبر تفعيل رمز تحقق جديد.`;
    }
    if (/invalid code/.test(lower)) {
      return 'رمز التحقق غير صحيح، يرجى التأكد من الرمز والمحاولة مرة أخرى.';
    }
    if (/invalid operation for this code/.test(lower)) {
      return 'رمز التحقق غير صالح لهذه العملية، يرجى طلب رمز جديد.';
    }
    if (/code expired/.test(lower)) {
      return 'انتهت صلاحية رمز التحقق، يرجى طلب رمز جديد.';
    }
    if (/incorrect password/.test(lower)) {
      return 'كلمة المرور الحالية غير صحيحة.';
    }
    if (/non alphanumeric|uppercase|lowercase|digit|too short|at least \d+ characters|password.*require/.test(lower)) {
      return 'كلمة المرور غير مستوفية للشروط: يجب ألا تقل عن 8 خانات وتتضمن حرفاً كبيراً وحرفاً صغيراً ورقماً ورمزاً خاصاً (مثل @ أو #).';
    }
    if (/not a valid e-mail/.test(lower)) {
      return 'يرجى إدخال بريد إلكتروني صحيح.';
    }
    if (/could not be sent|activation email|smtp|unauthorized ip/.test(lower)) {
      return 'تعذر إرسال البريد الإلكتروني من الخادم حالياً، يرجى المحاولة لاحقاً.';
    }
    if (/session has expired|refresh token/.test(lower)) {
      return 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.';
    }
    if (/too many requests/.test(lower)) {
      return 'تم إرسال طلبات كثيرة متتالية، يرجى الانتظار قليلاً والمحاولة مرة أخرى.';
    }
    if (/account created successfully/.test(lower)) {
      return 'تم إنشاء الحساب بنجاح! تم إرسال كود التفعيل المكون من 6 أرقام إلى بريدك الإلكتروني.';
    }
    if (/activation code sent/.test(lower)) {
      return 'تم إرسال رمز تفعيل جديد إلى بريدك الإلكتروني.';
    }
    if (/[\u0600-\u06FF]/.test(text) && !/failed:/i.test(text)) {
      return text;
    }
    if (/[\u0600-\u06FF]/.test(text)) {
      return text.replace(/^[A-Za-z\s:]+/, '').trim() || fallback;
    }

    return fallback;
  }

  private formatApiError(err: any, fallback: string): string {
    if (err?.status === 0) {
      return 'تعذر الاتصال بالخادم، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.';
    }
    if (err?.status === 429) {
      return 'تم إرسال طلبات كثيرة متتالية، يرجى الانتظار قليلاً والمحاولة مرة أخرى.';
    }

    const parts: string[] = [];
    if (typeof err?.error?.message === 'string') {
      parts.push(err.error.message);
    } else if (typeof err?.error === 'string') {
      parts.push(err.error);
    }

    const modelErrors = err?.error?.errors;
    if (modelErrors && typeof modelErrors === 'object') {
      for (const val of Object.values(modelErrors)) {
        if (Array.isArray(val)) {
          parts.push(...val.map(v => String(v)));
        }
      }
    }

    return this.localizeMessageText(parts.join(' '), fallback);
  }

  // --- Auth Handlers ---
  handleLogin() {
    if (!this.loginEmail || !this.loginPassword) {
      this.showAlert('اكتب البريد الإلكتروني وكلمة المرور.', 'danger');
      return;
    }
    this.authService.login({ email: this.loginEmail.trim(), password: this.loginPassword }).subscribe({
      next: (res) => {
        if (res.isSuccess) {
          this.isLoggedIn = true;
          this.showAlert('أهلاً بك مجدداً! تم تسجيل الدخول بنجاح.', 'success');
          this.loadProfile();
          this.loadStores();
        }
      },
      error: (err) => {
        const rawMsg = err.error?.message || '';
        const localized = this.formatApiError(err, 'تعذر تسجيل الدخول. تحقق من بياناتك.');
        if (rawMsg.includes('deactivated') || rawMsg.includes('activate') || rawMsg.includes('تفعيل')) {
          this.actEmail = this.loginEmail.trim();
          this.actCode = '';
          this.authView = 'activate';
          this.authService.sendActivation(this.actEmail).subscribe({
            next: () => this.showAlert('الحساب معطّل أو غير مفعّل. تم إرسال رمز التفعيل/الاستعادة إلى بريدك الإلكتروني.', 'info'),
            error: () => this.showAlert(localized, 'info')
          });
        } else {
          this.showAlert(localized, 'danger');
        }
      }
    });
  }

  handleRegister() {
    if (!this.regFullName || !this.regFullName.trim()) {
      this.showAlert('يرجى كتابة اسم التاجر أو المالك.', 'danger');
      return;
    }
    if (!this.regEmail || !this.regPassword) {
      this.showAlert('اكتب البريد الإلكتروني وكلمة المرور.', 'danger');
      return;
    }
    this.authService.register({
      email: this.regEmail.trim(),
      password: this.regPassword,
      fullName: this.regFullName.trim()
    }).subscribe({
      next: (res) => {
        const emailFailed = /could not be sent/i.test(res.message || '');
        this.showAlert(
          emailFailed
            ? 'تم إنشاء الحساب، لكن تعذر إرسال كود التفعيل. يرجى إعادة المحاولة من صفحة التفعيل.'
            : this.localizeMessageText(res.message || '', 'تم إنشاء الحساب بنجاح! تم إرسال كود التفعيل المكون من 6 أرقام إلى بريدك الإلكتروني.'),
          emailFailed ? 'danger' : 'success'
        );
        this.actEmail = this.regEmail.trim();
        this.actCode = '';
        this.authView = 'activate';
        this.cdr.detectChanges();
      },
      error: (err) => {
        const apiMessage = err.error?.message || '';
        const mailFailed = err.status === 500 || /could not be sent|activation email/i.test(apiMessage);
        this.showAlert(
          mailFailed
            ? 'تم إنشاء الحساب، لكن فشل إرسال كود التفعيل عبر البريد الإلكتروني حالياً.'
            : this.formatApiError(err, 'تعذر إنشاء الحساب. تأكد من استيفاء شروط كلمة المرور.'),
          'danger'
        );
        if (mailFailed && this.regEmail.trim()) {
          this.actEmail = this.regEmail.trim();
          this.actCode = '';
          this.authView = 'activate';
        }
        this.cdr.detectChanges();
      }
    });
  }

  handleVerifyActivation() {
    if (!this.actEmail || !this.actCode) {
      this.showAlert('اكتب البريد وكود التفعيل.', 'danger');
      return;
    }
    this.authService.verifyActivation(this.actEmail, this.actCode).subscribe({
      next: () => {
        this.showAlert('تم تفعيل الحساب بنجاح! يمكنك الآن تسجيل الدخول.', 'success');
        this.loginEmail = this.actEmail;
        this.authView = 'login';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.showAlert(this.formatApiError(err, 'كود التفعيل غير صحيح أو انتهت صلاحيته.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  handleResendActivationCode() {
    if (!this.actEmail) {
      this.showAlert('يرجى كتابة البريد الإلكتروني.', 'danger');
      return;
    }
    this.authService.sendActivation(this.actEmail).subscribe({
      next: (res) => {
        this.showAlert(this.localizeMessageText(res.message || '', 'تم إرسال كود تفعيل جديد إلى بريدك الإلكتروني.'), 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.showAlert(this.formatApiError(err, 'تعذر إرسال كود التفعيل حالياً.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  handleSendReset() {
    const email = this.forgotEmail.trim();
    if (!email) {
      this.showAlert('اكتب البريد الإلكتروني.', 'danger');
      return;
    }
    this.isSendingResetCode = true;
    this.authService.sendResetCode(email).subscribe({
      next: () => {
        this.isSendingResetCode = false;
        this.forgotEmail = email;
        this.forgotCode = '';
        this.forgotNewPassword = '';
        this.forgotConfirmPassword = '';
        this.authView = 'reset';
        this.showAlert('تم إرسال كود استرجاع كلمة المرور إلى بريدك.', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSendingResetCode = false;
        this.showAlert(this.formatApiError(err, 'تعذر إرسال كود استرجاع كلمة المرور.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  handleVerifyReset() {
    if (!this.forgotEmail || !this.forgotCode.trim() || !this.forgotNewPassword || !this.forgotConfirmPassword) {
      this.showAlert('يرجى ملء جميع الحقول.', 'danger');
      return;
    }
    if (this.forgotNewPassword.length < 8) {
      this.showAlert('يجب أن تتكون كلمة المرور الجديدة من 8 خانات على الأقل.', 'danger');
      return;
    }
    if (this.forgotNewPassword !== this.forgotConfirmPassword) {
      this.showAlert('كلمة المرور الجديدة وتأكيدها غير متطابقين.', 'danger');
      return;
    }
    this.isResettingPassword = true;
    this.authService.verifyResetCode({
      email: this.forgotEmail,
      code: this.forgotCode.trim(),
      newPassword: this.forgotNewPassword
    }).subscribe({
      next: () => {
        this.isResettingPassword = false;
        this.showAlert('تم تحديث كلمة المرور بنجاح! سجل الدخول بكلمتك الجديدة.', 'success');
        this.loginEmail = this.forgotEmail;
        this.forgotCode = '';
        this.forgotNewPassword = '';
        this.forgotConfirmPassword = '';
        this.authView = 'login';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isResettingPassword = false;
        this.showAlert(this.formatApiError(err, 'رمز التحقق غير صحيح أو كلمة المرور غير مستوفية للشروط.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  logout() {
    this.authService.logout();
    this.isLoggedIn = false;
    this.profile = null;
    this.stores = [];
    this.selectedStore = null;
    this.categories = [];
    this.products = [];
    this.currentTab = 'dashboard';
    this.authView = 'login';
    this.showAlert('تم تسجيل الخروج بنجاح.', 'info');
  }

  // Egyptian Governorates & Arabic Localization
  egyptianGovernorates: string[] = [
    'القاهرة', 'الجيزة', 'الإسكندرية', 'الشرقية', 'الدقهلية', 'القليوبية',
    'الغربية', 'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد',
    'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'بني سويف',
    'الفيوم', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
    'البحر الأحمر', 'الوادي الجديد', 'مطروح'
  ];

  translateToArabic(val: string | undefined | null): string {
    if (!val) return '';
    const map: Record<string, string> = {
      'Egypt': 'مصر',
      'Cairo': 'القاهرة',
      'Alexandria': 'الإسكندرية',
      'Giza': 'الجيزة',
      'Mansoura': 'المنصورة',
      'Zagazig': 'الزقازيق',
      'Tanta': 'طنطا'
    };
    return map[val.trim()] || val;
  }

  onZipCodeInput(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input) {
      this.editProfileData.address.zipCode = this.toArabicDigits(input.value);
    }
  }

  onPhoneInput(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input) {
      this.editProfileData.phoneNumber = this.toArabicDigits(input.value);
    }
  }

  // --- Profile ---
  loadProfile() {
    this.authService.getProfile().subscribe({
      next: (res) => {
        if (res.data) {
          this.profile = res.data;

          const firstName = res.data.firstName || '';
          const lastName = res.data.lastName || '';
          const street = res.data.address?.street || '';
          const city = res.data.address?.city || '';
          const government = res.data.address?.government || '';
          const country = res.data.address?.country || '';
          const rawZip = res.data.address?.zipCode || '';
          const zipCode = rawZip ? this.toArabicDigits(rawZip) : '';
          const rawPhone = res.data.phoneNumber || '';
          const phoneNumber = rawPhone ? this.toArabicDigits(rawPhone) : '';

          this.editProfileData = {
            firstName,
            lastName,
            phoneNumber,
            address: {
              street,
              city,
              state: res.data.address?.state || '',
              zipCode,
              country,
              government
            }
          };

          this.profile.firstName = firstName;
          this.profile.lastName = lastName;
          if (this.profile.address) {
            this.profile.address.street = street;
            this.profile.address.city = city;
            this.profile.address.government = government;
            this.profile.address.country = country;
            this.profile.address.zipCode = zipCode;
          }
          this.cdr.detectChanges();
        }
      }
    });
  }

  setProfileSubView(subView: 'overview' | 'edit' | 'change-password' | 'forgot-password' | 'delete-account') {
    this.profileSubView = subView;
    if (subView === 'delete-account') {
      this.confirmDeactivateAccount = false;
    } else if (subView === 'change-password' && !this.changePasswordCodeSent) {
      this.sendChangePasswordOtp();
    } else if (subView === 'forgot-password' && !this.profileResetCodeSent) {
      this.sendProfileResetOtp();
    }
    this.cdr.detectChanges();
  }

  handleDeleteAccount() {
    if (!this.confirmDeactivateAccount) {
      this.showAlert('يرجى تحديد مربع الموافقة أولاً لتأكيد تعطيل الحساب.', 'danger');
      return;
    }
    this.isDeactivatingAccount = true;
    this.authService.deleteMe().subscribe({
      next: (res) => {
        this.isDeactivatingAccount = false;
        this.confirmDeactivateAccount = false;
        this.profileSubView = 'overview';
        this.authService.logout(false);
        this.showAlert(
          this.localizeMessageText(res.message || '', 'تم تعطيل الحساب بنجاح. يمكنك استعادته قبل انتهاء مهلة الحذف النهائي.'),
          'info'
        );
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isDeactivatingAccount = false;
        this.showAlert(this.formatApiError(err, 'تعذر تعطيل الحساب حالياً.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  sendChangePasswordOtp() {
    const email = this.profile?.email;
    if (!email) {
      this.showAlert('تعذر العثور على البريد الإلكتروني للحساب.', 'danger');
      return;
    }
    this.isSendingChangePasswordCode = true;
    this.authService.sendChangePasswordCode(email).subscribe({
      next: () => {
        this.isSendingChangePasswordCode = false;
        this.changePasswordCodeSent = true;
        this.showAlert(`تم إرسال رمز التحقق لتغيير كلمة المرور إلى بريدك: ${email}`, 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSendingChangePasswordCode = false;
        this.showAlert(this.formatApiError(err, 'تعذر إرسال رمز التحقق. يرجى المحاولة مرة أخرى.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  handleVerifyChangePasswordWithOtp() {
    const email = this.profile?.email;
    if (!email) {
      this.showAlert('تعذر تحديد البريد الإلكتروني.', 'danger');
      return;
    }
    if (!this.changePasswordCode || !this.changePasswordOld || !this.changePasswordNew || !this.changePasswordConfirm) {
      this.showAlert('يرجى ملء جميع الحقول ورمز التحقق.', 'danger');
      return;
    }
    if (this.changePasswordNew.length < 8) {
      this.showAlert('يجب أن تتكون كلمة المرور الجديدة من 8 خانات على الأقل.', 'danger');
      return;
    }
    if (this.changePasswordNew !== this.changePasswordConfirm) {
      this.showAlert('كلمة المرور الجديدة وتأكيدها غير متطابقين.', 'danger');
      return;
    }

    this.isVerifyingChangePassword = true;
    this.authService.verifyChangePasswordCode({
      email,
      code: this.changePasswordCode.trim(),
      oldPassword: this.changePasswordOld,
      newPassword: this.changePasswordNew
    }).subscribe({
      next: () => {
        this.isVerifyingChangePassword = false;
        this.showAlert('تم التحقق وتغيير كلمة المرور بنجاح!', 'success');
        this.changePasswordCode = '';
        this.changePasswordOld = '';
        this.changePasswordNew = '';
        this.changePasswordConfirm = '';
        this.changePasswordCodeSent = false;
        this.profileSubView = 'overview';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isVerifyingChangePassword = false;
        this.showAlert(this.formatApiError(err, 'تعذر تغيير كلمة المرور. تأكد من صحة رمز التحقق وكلمة المرور الحالية.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  sendProfileResetOtp() {
    const email = this.profile?.email;
    if (!email) {
      this.showAlert('تعذر العثور على البريد الإلكتروني للحساب.', 'danger');
      return;
    }
    this.isSendingProfileResetCode = true;
    this.authService.sendResetCode(email).subscribe({
      next: () => {
        this.isSendingProfileResetCode = false;
        this.profileResetCodeSent = true;
        this.showAlert(`تم إرسال رمز استعادة كلمة المرور إلى بريدك: ${email}`, 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSendingProfileResetCode = false;
        this.showAlert(this.formatApiError(err, 'تعذر إرسال رمز الاستعادة.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  handleVerifyProfileResetWithOtp() {
    const email = this.profile?.email;
    if (!email) {
      this.showAlert('تعذر تحديد البريد الإلكتروني.', 'danger');
      return;
    }
    if (!this.profileResetCode || !this.profileResetNew || !this.profileResetConfirm) {
      this.showAlert('يرجى ملء رمز التحقق وكلمة المرور الجديدة وتأكيدها.', 'danger');
      return;
    }
    if (this.profileResetNew.length < 8) {
      this.showAlert('يجب أن تتكون كلمة المرور الجديدة من 8 خانات على الأقل.', 'danger');
      return;
    }
    if (this.profileResetNew !== this.profileResetConfirm) {
      this.showAlert('كلمة المرور الجديدة وتأكيدها غير متطابقين.', 'danger');
      return;
    }

    this.isVerifyingProfileReset = true;
    this.authService.verifyResetCode({
      email,
      code: this.profileResetCode.trim(),
      newPassword: this.profileResetNew
    }).subscribe({
      next: () => {
        this.isVerifyingProfileReset = false;
        this.showAlert('تم استعادة وتعيين كلمة المرور بنجاح!', 'success');
        this.profileResetCode = '';
        this.profileResetNew = '';
        this.profileResetConfirm = '';
        this.profileResetCodeSent = false;
        this.profileSubView = 'overview';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isVerifyingProfileReset = false;
        this.showAlert(this.formatApiError(err, 'تعذر استعادة كلمة المرور. تأكد من صحة رمز التحقق.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  saveProfile() {
    const payload = {
      firstName: this.editProfileData.firstName,
      lastName: this.editProfileData.lastName,
      phoneNumber: this.editProfileData.phoneNumber,
      street: this.editProfileData.address?.street,
      city: this.editProfileData.address?.city,
      state: this.editProfileData.address?.state,
      zipCode: this.editProfileData.address?.zipCode,
      country: this.editProfileData.address?.country,
      government: this.editProfileData.address?.government
    };

    this.authService.updateProfile(payload).subscribe({
      next: () => {
        this.showAlert('تم حفظ تعديلات الملف الشخصي بنجاح.', 'success');
        this.profileSubView = 'overview';
        this.loadProfile();
      },
      error: (err) => this.showAlert(this.formatApiError(err, 'تعذر حفظ البيانات.'), 'danger')
    });
  }

  handleChangePassword() {
    if (!this.currentPassword || !this.newPassword || !this.confirmNewPassword) {
      this.showAlert('يرجى ملء جميع حقول كلمة المرور.', 'danger');
      return;
    }
    if (this.newPassword.length < 8) {
      this.showAlert('يجب أن تتكون كلمة المرور الجديدة من 8 خانات على الأقل.', 'danger');
      return;
    }
    if (this.newPassword !== this.confirmNewPassword) {
      this.showAlert('كلمة المرور الجديدة وتأكيدها غير متطابقين.', 'danger');
      return;
    }
    this.isChangingPassword = true;
    this.authService.changePassword({
      currentPassword: this.currentPassword,
      newPassword: this.newPassword
    }).subscribe({
      next: () => {
        this.isChangingPassword = false;
        this.showAlert('تم تغيير كلمة المرور بنجاح!', 'success');
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmNewPassword = '';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isChangingPassword = false;
        this.showAlert(this.formatApiError(err, 'تعذر تغيير كلمة المرور. تأكد من كلمة المرور الحالية واستيفاء الشروط.'), 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  // --- Stores & Branches Management ---
  loadStores(selectStoreId?: number) {
    this.isLoadingStores = true;
    this.storeService.getMyStores().subscribe({
      next: (res) => {
        this.isLoadingStores = false;
        this.stores = res.data || [];
        if (this.stores.length > 0) {
          if (selectStoreId) {
            this.selectedStore = this.stores.find(s => s.id === selectStoreId) || this.stores[0];
          } else if (!this.selectedStore) {
            this.selectedStore = this.stores[0];
          } else {
            this.selectedStore = this.stores.find(s => s.id === this.selectedStore!.id) || this.stores[0];
          }
          this.loadStoreData();
        } else {
          this.selectedStore = null;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingStores = false;
        this.showAlert('تعذر تحميل بيانات الفروع.', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  onSelectStore(store: Store) {
    this.selectedStore = store;
    this.selectedCategoryForMap = null;
    this.selectedSubCategoryForMap = null;
    this.loadStoreData();
    this.cdr.detectChanges();
  }

  loadStoreData() {
    if (!this.selectedStore) return;
    this.loadCategories();
    this.loadProducts();
    this.loadDevices();
  }

  openCreateStoreModal() {
    this.storeFormMode = 'create';
    this.storeFormData = { id: 0, name: '', address: '', city: '', isActive: true };
    this.showStoreModal = true;
  }

  openEditStoreModal(store: Store, event?: Event) {
    if (event) event.stopPropagation();
    this.storeFormMode = 'edit';
    this.storeFormData = {
      id: store.id,
      name: store.name,
      address: store.address || '',
      city: store.city || '',
      isActive: store.isActive
    };
    this.showStoreModal = true;
  }

  saveStore() {
    if (!this.storeFormData.name.trim()) {
      this.showAlert('اسم الفرع / المتجر مطلوب.', 'danger');
      return;
    }
    if (this.storeFormMode === 'create') {
      this.storeService.createStore({
        name: this.storeFormData.name,
        address: this.storeFormData.address,
        city: this.storeFormData.city
      }).subscribe({
        next: (res) => {
          this.showAlert('تم إنشاء الفرع بنجاح.', 'success');
          this.showStoreModal = false;
          this.loadStores(res.data?.id);
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر إضافة الفرع.'), 'danger')
      });
    } else {
      this.storeService.updateStore(this.storeFormData.id, {
        name: this.storeFormData.name,
        address: this.storeFormData.address,
        city: this.storeFormData.city,
        isActive: this.storeFormData.isActive
      }).subscribe({
        next: () => {
          this.showAlert('تم حفظ تعديلات الفرع بنجاح.', 'success');
          this.showStoreModal = false;
          this.loadStores(this.storeFormData.id);
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر تعديل الفرع.'), 'danger')
      });
    }
  }

  deleteStore(store: Store, event: Event) {
    event.stopPropagation();
    if (!confirm(`هل أنت متأكد من حذف الفرع "${store.name}" وكافة منتجاته وأقسامه؟`)) return;
    this.storeService.deleteStore(store.id).subscribe({
      next: () => {
        this.showAlert('تم حذف الفرع بنجاح.', 'success');
        this.loadStores();
      },
      error: (err) => this.showAlert(this.formatApiError(err, 'تعذر حذف الفرع.'), 'danger')
    });
  }

  // --- Categories & Store Map ---
  loadCategories() {
    if (!this.selectedStore) return;
    this.isLoadingCategories = true;
    this.categoryService.getStoreCategories(this.selectedStore.id).subscribe({
      next: (res) => {
        this.isLoadingCategories = false;
        this.categories = res.data || [];
        this.initCategoryPositions();
        if (this.selectedCategoryForMap) {
          this.selectedCategoryForMap = this.categories.find(c => c.id === this.selectedCategoryForMap!.id) || null;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingCategories = false;
        this.showAlert('تعذر جلب الأقسام.', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  private initCategoryPositions() {
    if (this.selectedStore?.latitude && this.selectedStore?.longitude) {
      const ex = parseFloat(this.selectedStore.latitude);
      const ey = parseFloat(this.selectedStore.longitude);
      if (!isNaN(ex) && !isNaN(ey) && ex > 0 && ey > 0) {
        this.entrancePosition = { x: ex, y: ey };
      }
    } else {
      try {
        const savedBeacon = localStorage.getItem('mudar_beacon_pos');
        if (savedBeacon) {
          this.entrancePosition = JSON.parse(savedBeacon);
        }
      } catch { }
    }

    // Read saved positions or lay them out smartly using perimeterSlots
    this.categories.forEach((cat, index) => {
      if (cat.gridX != null && cat.gridY != null && cat.gridX > 0 && cat.gridY > 0) {
        this.categoryPositions[cat.id] = { x: cat.gridX, y: cat.gridY };
      } else {
        const slot = this.getPerimeterSlot(index);
        this.categoryPositions[cat.id] = { x: slot.x, y: slot.y };
      }
    });
  }

  // --- Drag and Drop Logic (Touch, Mobile, Tablet, Mouse) ---
  startDrag(type: 'beacon' | 'category' | 'subcategory', id?: number, event?: MouseEvent | TouchEvent) {
    if (event) {
      event.stopPropagation();
    }
    this.dragMoved = false;
    this.draggingItem = {
      type,
      id,
      offsetX: 0,
      offsetY: 0
    };
  }

  onTouchStart(type: 'beacon' | 'category' | 'subcategory', id?: number, event?: TouchEvent) {
    if (event) {
      event.stopPropagation();
    }
    this.dragMoved = false;
    this.draggingItem = {
      type,
      id,
      offsetX: 0,
      offsetY: 0
    };
  }

  onCanvasMouseMove(event: MouseEvent) {
    if (!this.draggingItem) return;
    this.dragMoved = true;
    const canvas = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const clientX = event.clientX;
    const clientY = event.clientY;

    let xPercent = Math.round(((clientX - canvas.left) / canvas.width) * 100);
    let yPercent = Math.round(((clientY - canvas.top) / canvas.height) * 100);

    // Clamp inside viewport
    xPercent = Math.max(5, Math.min(95, xPercent));
    yPercent = Math.max(5, Math.min(95, yPercent));

    if (this.draggingItem.type === 'beacon') {
      this.entrancePosition = { x: xPercent, y: yPercent };
    } else if (this.draggingItem.id) {
      this.categoryPositions[this.draggingItem.id] = { x: xPercent, y: yPercent };
    }
    this.cdr.detectChanges();
  }

  onTouchMove(event: TouchEvent) {
    if (!this.draggingItem || !event.touches || event.touches.length === 0) return;
    this.dragMoved = true;
    if (event.cancelable) {
      event.preventDefault(); // Stop mobile browser page scrolling while dragging
    }
    const touch = event.touches[0];
    const canvas = (event.currentTarget as HTMLElement).getBoundingClientRect();

    let xPercent = Math.round(((touch.clientX - canvas.left) / canvas.width) * 100);
    let yPercent = Math.round(((touch.clientY - canvas.top) / canvas.height) * 100);

    // Clamp inside viewport
    xPercent = Math.max(5, Math.min(95, xPercent));
    yPercent = Math.max(5, Math.min(95, yPercent));

    if (this.draggingItem.type === 'beacon') {
      this.entrancePosition = { x: xPercent, y: yPercent };
    } else if (this.draggingItem.id) {
      this.categoryPositions[this.draggingItem.id] = { x: xPercent, y: yPercent };
    }
    this.cdr.detectChanges();
  }

  onTouchEnd() {
    this.stopDrag();
  }

  stopDrag() {
    if (!this.draggingItem) return;

    if (this.draggingItem.type === 'beacon') {
      try {
        localStorage.setItem('mudar_beacon_pos', JSON.stringify(this.entrancePosition));
      } catch { }
    } else if (this.draggingItem.id) {
      const catId = this.draggingItem.id;
      const pos = this.categoryPositions[catId];
      if (pos) {
        // Persist category position to backend PATCH endpoint
        this.categoryService.updatePosition(catId, {
          gridX: pos.x,
          gridY: pos.y
        }).subscribe({
          next: () => {
            // Updated successfully in database
          },
          error: () => {
            // Keep local position
          }
        });
      }
    }

    this.draggingItem = null;
    setTimeout(() => {
      this.dragMoved = false;
    }, 150);
    this.cdr.detectChanges();
  }

  openCreateCategoryModal(parentCat?: Category, event?: Event) {
    if (event) event.stopPropagation();
    this.categoryFormMode = 'create';
    this.categoryFormData = {
      id: 0,
      name: '',
      description: '',
      parentCategoryId: parentCat ? parentCat.id : null,
      gridX: 0,
      gridY: 0,
      width: 1,
      height: 1,
      colorHex: '#B08D57',
      isVisible: true
    };
    this.showCategoryModal = true;
    this.cdr.detectChanges();
  }

  openEditCategoryModal(c: Category, event?: Event) {
    if (event) event.stopPropagation();
    this.categoryFormMode = 'edit';
    this.categoryFormData = {
      id: c.id,
      name: c.name,
      description: c.description || '',
      parentCategoryId: c.parentCategoryId || null,
      gridX: c.gridX || 0,
      gridY: c.gridY || 0,
      width: c.width || 1,
      height: c.height || 1,
      colorHex: c.colorHex || '#1e3a8a',
      isVisible: c.isVisible
    };
    this.showCategoryModal = true;
  }

  saveCategory() {
    if (!this.selectedStore) return;
    if (!this.categoryFormData.name.trim()) {
      this.showAlert('اسم القسم مطلوب.', 'danger');
      return;
    }

    if (this.categoryFormMode === 'create') {
      this.categoryService.createCategory({
        name: this.categoryFormData.name,
        description: this.categoryFormData.description,
        storeId: this.selectedStore.id,
        parentCategoryId: this.categoryFormData.parentCategoryId,
        gridX: this.categoryFormData.gridX,
        gridY: this.categoryFormData.gridY,
        width: this.categoryFormData.width,
        height: this.categoryFormData.height,
        colorHex: this.categoryFormData.colorHex,
        isVisible: this.categoryFormData.isVisible
      }).subscribe({
        next: () => {
          this.showAlert('تم إنشاء القسم بنجاح.', 'success');
          this.showCategoryModal = false;
          this.loadCategories();
          this.loadStores(this.selectedStore?.id);
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر إضافة القسم.'), 'danger')
      });
    } else {
      this.categoryService.updateCategory(this.categoryFormData.id, {
        name: this.categoryFormData.name,
        description: this.categoryFormData.description,
        parentCategoryId: this.categoryFormData.parentCategoryId,
        gridX: this.categoryFormData.gridX,
        gridY: this.categoryFormData.gridY,
        width: this.categoryFormData.width,
        height: this.categoryFormData.height,
        colorHex: this.categoryFormData.colorHex,
        isVisible: this.categoryFormData.isVisible
      }).subscribe({
        next: () => {
          this.showAlert('تم تعديل القسم بنجاح.', 'success');
          this.showCategoryModal = false;
          this.loadCategories();
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر تعديل القسم.'), 'danger')
      });
    }
  }

  toggleCategoryVisibility(c: Category, event: Event) {
    event.stopPropagation();
    const newStatus = !c.isVisible;
    this.categoryService.toggleVisibility(c.id, newStatus).subscribe({
      next: () => {
        c.isVisible = newStatus;
        this.showAlert(newStatus ? 'تم إظهار القسم للزبائن.' : 'تم إخفاء القسم بنجاح.', 'success');
      },
      error: () => this.showAlert('تعذر تعديل حالة العرض.', 'danger')
    });
  }

  promptDeleteCategory(c: Category, event: Event) {
    event.stopPropagation();
    this.deletingCategory = c;
    this.deleteProductsChoice = true;
    this.showDeleteCatModal = true;
  }

  confirmDeleteCategory() {
    if (!this.deletingCategory) return;
    const catToDelete = this.deletingCategory;
    this.categoryService.deleteCategory(catToDelete.id, true).subscribe({
      next: (res) => {
        this.showAlert(res.message || 'تم حذف القسم بنجاح.', 'success');
        this.showDeleteCatModal = false;
        this.deletingCategory = null;
        if (this.selectedCategoryForMap?.id === catToDelete.id) {
          this.selectedCategoryForMap = null;
        }
        this.loadCategories();
        this.loadProducts();
        this.loadStores(this.selectedStore?.id);
      },
      error: (err) => this.showAlert(this.formatApiError(err, 'تعذر حذف القسم.'), 'danger')
    });
  }

  // Map interactions & Layout (Matching Reference Images 5 & 6)
  getCategoryColor(cat: Category, index: number): string {
    if (cat.colorHex && cat.colorHex !== '#B08D57' && cat.colorHex !== '#ffffff' && cat.colorHex.startsWith('#')) {
      return cat.colorHex;
    }
    return this.luxuryCategoryColors[index % this.luxuryCategoryColors.length];
  }

  getPerimeterSlot(index: number): { x: number; y: number } {
    return this.perimeterSlots[index % this.perimeterSlots.length];
  }

  isCategoryActive(cat: Category): boolean {
    return this.selectedCategoryForMap?.id === cat.id;
  }

  getActiveCategoryPinCoords(): { x: number; y: number } | null {
    if (!this.selectedCategoryForMap) return null;
    const catId = this.selectedCategoryForMap.id;
    const pos = this.categoryPositions[catId];
    if (!pos) {
      const idx = this.categories.findIndex(c => c.id === catId);
      const slot = this.getPerimeterSlot(idx >= 0 ? idx : 0);
      return { x: slot.x, y: Math.min(94, slot.y + 14) };
    }
    return {
      x: pos.x,
      y: Math.min(94, pos.y + 14)
    };
  }

  onCategoryCardClick(cat: Category, event: MouseEvent) {
    if (this.dragMoved) return;
    event.stopPropagation();
    if (this.selectedCategoryForMap?.id === cat.id) {
      // Keep open or toggle subcategory if needed
    } else {
      this.selectCategoryForMap(cat);
    }
  }

  onSubCategoryClick(sub: Category, event: MouseEvent) {
    event.stopPropagation();
    if (this.dragMoved) return;
    if (this.selectedSubCategoryForMap?.id === sub.id) {
      this.selectedSubCategoryForMap = null;
      this.selectedMapFilterSubCategoryId = null;
      if (this.selectedCategoryForMap) {
        this.loadCategoryMapProducts(this.selectedCategoryForMap.id);
      }
    } else {
      this.selectedSubCategoryForMap = sub;
      this.selectedMapFilterSubCategoryId = sub.id;
      this.loadCategoryMapProducts(sub.id);
    }
  }

  onCanvasBackgroundClick(event: MouseEvent) {
    if (this.dragMoved) return;
    const target = event.target as HTMLElement;
    if (target.classList.contains('map-viewport-interactive') || target.tagName.toLowerCase() === 'svg' || target.classList.contains('map-path-svg-overlay')) {
      this.clearMapSelection();
    }
  }

  autoArrangeMapLayout() {
    this.categories.forEach((cat, idx) => {
      const slot = this.getPerimeterSlot(idx);
      this.categoryPositions[cat.id] = { x: slot.x, y: slot.y };
      this.categoryService.updatePosition(cat.id, { gridX: slot.x, gridY: slot.y }).subscribe({
        error: () => { }
      });
    });
    this.entrancePosition = { x: 50, y: 90 };
    try {
      localStorage.setItem('mudar_beacon_pos', JSON.stringify(this.entrancePosition));
    } catch { }
    this.showAlert('تم إعادة ترتيب أقسام المتجر على محيط الصالة تلقائياً.', 'success');
    this.cdr.detectChanges();
  }

  selectCategoryForMap(c: Category) {
    this.selectedCategoryForMap = c;
    this.selectedSubCategoryForMap = null;
    this.selectedMapFilterSubCategoryId = null;
    this.loadCategoryMapProducts(c.id);
  }

  clearMapSelection() {
    this.selectedCategoryForMap = null;
    this.selectedSubCategoryForMap = null;
    this.selectedMapFilterSubCategoryId = null;
    this.categoryMapProducts = [];
    this.cdr.detectChanges();
  }

  loadCategoryMapProducts(categoryId: number) {
    if (!this.selectedStore) return;
    this.isLoadingMapProductsList = true;
    this.categoryMapProducts = [];
    this.cdr.detectChanges();

    this.productService.getStoreProducts(this.selectedStore.id, categoryId).subscribe({
      next: (res) => {
        this.isLoadingMapProductsList = false;
        this.categoryMapProducts = res.data || [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingMapProductsList = false;
        this.cdr.detectChanges();
      }
    });
  }

  selectSubCategory(sub: Category) {
    this.selectedSubCategoryForMap = sub;
  }

  onSubCategoryBoxClick(sub: Category) {
    if (this.dragMoved) return;
    if (this.selectedSubCategoryForMap?.id === sub.id) {
      // Toggle off subcategory filter and show all products of the parent category
      this.selectedSubCategoryForMap = null;
      this.selectedMapFilterSubCategoryId = null;
      if (this.selectedCategoryForMap) {
        this.loadCategoryMapProducts(this.selectedCategoryForMap.id);
      }
    } else {
      this.selectedSubCategoryForMap = sub;
      this.selectedMapFilterSubCategoryId = sub.id;
      this.loadCategoryMapProducts(sub.id);
    }
  }

  onFloorCategoryBoxClick(cat: Category) {
    if (this.dragMoved) return;
    this.selectCategoryForMap(cat);
  }

  // --- Devices Management (Connected to Backend API) ---
  loadDevices() {
    if (!this.selectedStore) {
      this.devices = [];
      return;
    }
    this.isLoadingDevices = true;
    this.deviceService.getStoreDevices(this.selectedStore.id).subscribe({
      next: (res) => {
        this.isLoadingDevices = false;
        this.devices = res.data || [];
        if (this.selectedStore) {
          this.selectedStore.devicesCount = this.devices.length;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingDevices = false;
        this.devices = [];
        this.cdr.detectChanges();
      }
    });
  }

  getStoreDevices(): any[] {
    return this.devices;
  }

  openCreateDeviceModal() {
    this.deviceFormMode = 'create';
    this.editingDeviceId = 0;
    this.deviceFormData = {
      name: '',
      deviceCode: 'DEV-' + Math.floor(1000 + Math.random() * 9000),
      type: 'CountingSensor',
      isOnline: true
    };
    this.showDeviceModal = true;
    this.cdr.detectChanges();
  }

  openEditDeviceModal(device: any) {
    this.deviceFormMode = 'edit';
    this.editingDeviceId = device.id;
    this.deviceFormData = {
      name: device.name,
      deviceCode: device.deviceCode,
      type: device.type || 'SmartCamera',
      isOnline: !!device.isOnline
    };
    this.showDeviceModal = true;
    this.cdr.detectChanges();
  }

  saveDevice() {
    if (!this.selectedStore) return;
    if (!this.deviceFormData.name.trim() || (this.deviceFormMode === 'create' && !this.deviceFormData.deviceCode.trim())) {
      this.showAlert('يرجى كتابة اسم الجهاز وكود الجهاز التعريفي.', 'danger');
      return;
    }

    if (this.deviceFormMode === 'create') {
      this.deviceService.createDevice({
        storeId: this.selectedStore.id,
        name: this.deviceFormData.name.trim(),
        deviceCode: this.deviceFormData.deviceCode.trim(),
        type: this.deviceFormData.type,
        isOnline: this.deviceFormData.isOnline
      }).subscribe({
        next: () => {
          this.showDeviceModal = false;
          this.showAlert('تم تسجيل وربط الجهاز بنجاح في قاعدة البيانات.', 'success');
          this.loadDevices();
          this.loadStores(this.selectedStore?.id);
        },
        error: (err) => {
          this.showAlert(this.formatApiError(err, 'تعذر تسجيل الجهاز.'), 'danger');
        }
      });
    } else {
      this.deviceService.updateDevice(this.editingDeviceId, {
        name: this.deviceFormData.name.trim(),
        type: this.deviceFormData.type,
        isOnline: this.deviceFormData.isOnline
      }).subscribe({
        next: () => {
          this.showDeviceModal = false;
          this.showAlert('تم تعديل بيانات الجهاز بنجاح.', 'success');
          this.loadDevices();
        },
        error: (err) => {
          this.showAlert(this.formatApiError(err, 'تعذر تعديل بيانات الجهاز.'), 'danger');
        }
      });
    }
  }

  formatLastPing(iso?: string): string {
    if (!iso) return 'لا يوجد اتصال مسجل بعد';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'لا يوجد اتصال مسجل بعد';
    return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
  }

  deleteDevice(device: any) {
    if (!this.selectedStore) return;
    if (!confirm(`هل أنت متأكد من إزالة الجهاز "${device.name}"؟`)) return;
    this.deviceService.deleteDevice(device.id).subscribe({
      next: () => {
        this.showAlert('تم حذف الجهاز بنجاح من قاعدة البيانات.', 'info');
        this.loadDevices();
        this.loadStores(this.selectedStore?.id);
      },
      error: (err) => {
        this.showAlert(this.formatApiError(err, 'تعذر إزالة الجهاز.'), 'danger');
      }
    });
  }

  toggleDeviceStatus(device: any) {
    const newStatus = !device.isOnline;
    this.deviceService.updateStatus(device.id, newStatus).subscribe({
      next: () => {
        device.isOnline = newStatus;
        this.showAlert(`تم تحديث حالة الجهاز إلى ${newStatus ? 'متصل' : 'غير متصل'}.`, 'success');
        this.cdr.detectChanges();
      },
      error: () => {
        this.showAlert('تعذر تحديث حالة الجهاز.', 'danger');
      }
    });
  }

  // --- Save Map Coordinates to Backend API ---
  saveMapLayout() {
    if (!this.selectedStore) return;
    this.isSavingMapLayout = true;
    const catPositions = Object.keys(this.categoryPositions).map(k => ({
      categoryId: parseInt(k, 10),
      gridX: Math.round(this.categoryPositions[parseInt(k, 10)].x),
      gridY: Math.round(this.categoryPositions[parseInt(k, 10)].y)
    }));

    const payload = {
      entranceX: Math.round(this.entrancePosition.x),
      entranceY: Math.round(this.entrancePosition.y),
      categories: catPositions
    };

    this.categoryService.saveMapLayout(this.selectedStore.id, payload).subscribe({
      next: () => {
        this.isSavingMapLayout = false;
        if (this.selectedStore) {
          this.selectedStore.latitude = payload.entranceX.toString();
          this.selectedStore.longitude = payload.entranceY.toString();
        }
        this.showAlert('تم الحفظ', 'success');
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSavingMapLayout = false;
        this.showAlert('تعذر حفظ إحداثيات الخريطة على الخادم.', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  getDeviceTypeLabel(type: string): string {
    const found = this.deviceTypes.find(t => t.value === type);
    return found ? found.label : type;
  }

  openCategoryProductsModal(cat: Category) {
    if (!this.selectedStore) return;
    this.modalCategory = cat;
    this.showCategoryProductsModal = true;
    this.isLoadingModalProducts = true;
    this.modalProducts = [];
    this.cdr.detectChanges();

    this.productService.getStoreProducts(this.selectedStore.id, cat.id).subscribe({
      next: (res) => {
        this.isLoadingModalProducts = false;
        this.modalProducts = res.data || [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingModalProducts = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeCategoryProductsModal() {
    this.showCategoryProductsModal = false;
    this.modalCategory = null;
    this.modalProducts = [];
    this.cdr.detectChanges();
  }

  goToProductsPageForCategory(catId: number) {
    this.closeCategoryProductsModal();
    this.productFilterCategory = catId;
    this.setTab('products');
    this.loadProducts();
  }

  openAddProductForCategory(cat: Category | null) {
    this.closeCategoryProductsModal();
    this.openCreateProductModal();
    if (cat) {
      this.productFormData.categoryId = cat.id;
    }
  }

  // --- Products Management ---
  loadProducts() {
    if (!this.selectedStore) return;
    this.isLoadingProducts = true;
    this.productService.getStoreProducts(this.selectedStore.id, this.productFilterCategory).subscribe({
      next: (res) => {
        this.isLoadingProducts = false;
        this.products = res.data || [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingProducts = false;
        this.showAlert('تعذر جلب المنتجات.', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  searchProductByBarcode() {
    if (!this.selectedStore) return;
    if (!this.productSearchBarcode.trim()) {
      this.loadProducts();
      return;
    }
    this.productService.getProductByBarcode(this.selectedStore.id, this.productSearchBarcode.trim()).subscribe({
      next: (res) => {
        if (res.data) {
          this.products = [res.data];
        } else {
          this.products = [];
          this.showAlert('لم يتم العثور على منتج بهذا الباركود.', 'info');
        }
      },
      error: () => {
        this.products = [];
        this.showAlert('لم يتم العثور على منتج بهذا الباركود.', 'info');
      }
    });
  }

  openCreateProductModal() {
    this.productFormMode = 'create';
    this.productFormData = {
      id: 0,
      name: '',
      description: '',
      barcode: '',
      price: 0,
      stock: 0,
      categoryId: null,
      isVisible: true
    };
    this.showProductModal = true;
  }

  openEditProductModal(p: Product) {
    this.productFormMode = 'edit';
    this.productFormData = {
      id: p.id,
      name: p.name,
      description: p.description || '',
      barcode: p.barcode,
      price: p.price,
      stock: p.stock,
      categoryId: p.categoryId,
      isVisible: p.isVisible
    };
    this.showProductModal = true;
  }

  saveProduct() {
    if (!this.selectedStore) return;
    if (!this.productFormData.name.trim() || !this.productFormData.barcode.trim()) {
      this.showAlert('اسم المنتج والباركود كلاهما مطلوب.', 'danger');
      return;
    }
    if (!this.productFormData.categoryId) {
      this.showAlert('يرجى اختيار القسم / الفئة للمنتج.', 'danger');
      return;
    }

    if (this.productFormMode === 'create') {
      this.productService.createProduct({
        name: this.productFormData.name,
        description: this.productFormData.description,
        barcode: this.productFormData.barcode,
        price: this.productFormData.price,
        stock: this.productFormData.stock,
        categoryId: this.productFormData.categoryId,
        storeId: this.selectedStore.id,
        isVisible: this.productFormData.isVisible
      }).subscribe({
        next: () => {
          this.showAlert('تمت إضافة المنتج بنجاح.', 'success');
          this.showProductModal = false;
          this.loadProducts();
          this.loadCategories();
          this.loadStores(this.selectedStore?.id);
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر إضافة المنتج.'), 'danger')
      });
    } else {
      this.productService.updateProduct(this.productFormData.id, {
        name: this.productFormData.name,
        description: this.productFormData.description,
        barcode: this.productFormData.barcode,
        price: this.productFormData.price,
        stock: this.productFormData.stock,
        categoryId: this.productFormData.categoryId,
        isVisible: this.productFormData.isVisible
      }).subscribe({
        next: () => {
          this.showAlert('تم حفظ تعديلات المنتج بنجاح.', 'success');
          this.showProductModal = false;
          this.loadProducts();
          this.loadCategories();
        },
        error: (err) => this.showAlert(this.formatApiError(err, 'تعذر تعديل المنتج.'), 'danger')
      });
    }
  }

  toggleProductVisibility(p: Product) {
    const newStatus = !p.isVisible;
    this.productService.toggleVisibility(p.id, newStatus).subscribe({
      next: () => {
        p.isVisible = newStatus;
        this.showAlert(newStatus ? 'المنتج معروض للزبائن الآن.' : 'تم إخفاء المنتج بنجاح.', 'success');
      },
      error: () => this.showAlert('تعذر تعديل حالة المنتج.', 'danger')
    });
  }

  deleteProduct(p: Product) {
    if (!confirm(`هل أنت متأكد من حذف المنتج "${p.name}" نهائياً؟`)) return;
    this.productService.deleteProduct(p.id).subscribe({
      next: () => {
        this.showAlert('تم حذف المنتج بنجاح.', 'success');
        this.loadProducts();
        this.loadCategories();
        this.loadStores(this.selectedStore?.id);
      },
      error: () => this.showAlert('تعذر حذف المنتج.', 'danger')
    });
  }

  // Total products sum for owner
  getTotalProductsCount(): number {
    return this.stores.reduce((acc, s) => acc + (s.productsCount || 0), 0);
  }

  getTotalCategoriesCount(): number {
    return this.stores.reduce((acc, s) => acc + (s.categoriesCount || 0), 0);
  }
}
