import React, { useState } from 'react';
import { 
  X, 
  User, 
  ShieldCheck, 
  Phone, 
  Lock, 
  KeyRound, 
  CheckCircle2, 
  Sparkles, 
  Building2, 
  ArrowRight, 
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  MapPin,
  Check,
  ShoppingBag,
  ArrowLeft,
  Mail,
  FileCheck
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';

export const TwoPortalLoginGate: React.FC = () => {
  const { 
    isLoginModalOpen, 
    setIsLoginModalOpen, 
    loginModalInitialTab, 
    loginAsAdmin,
    showToast,
    storeSettings,
    setCurrentView
  } = useShop();

  // Mode: 'portal_choice' | 'admin'
  const [viewMode, setViewMode] = useState<'portal_choice' | 'admin'>(
    loginModalInitialTab === 'admin' ? 'admin' : 'portal_choice'
  );

  // Sync mode if initialTab changed
  React.useEffect(() => {
    if (loginModalInitialTab === 'admin') {
      setViewMode('admin');
    } else {
      setViewMode('portal_choice');
    }
  }, [loginModalInitialTab, isLoginModalOpen]);

  // Admin sub-tab: 'login' | 'first_time_register'
  const [adminTab, setAdminTab] = useState<'login' | 'first_time_register'>('login');

  // Existing Admin Login state
  const [adminPhone, setAdminPhone] = useState('');
  const [isAdminPhoneVerified, setIsAdminPhoneVerified] = useState(false);
  const [adminUserId, setAdminUserId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminError, setAdminError] = useState('');

  // First-Time Shopkeeper Registration state
  const [registerForm, setRegisterForm] = useState({
    email: '',
    gstin: '',
    newUserId: 'admin',
    newPassword: '',
    confirmPassword: '',
  });
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [isRegisteringAdmin, setIsRegisteringAdmin] = useState(false);

  // Forgot password flow
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotStep, setForgotStep] = useState<'enter_phone' | 'enter_otp' | 'new_password'>('enter_phone');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [simulatedOtp, setSimulatedOtp] = useState('');

  if (!isLoginModalOpen) return null;

  // Handle immediate entry into customer storefront with zero barriers
  const handleEnterCustomerPortal = () => {
    setIsLoginModalOpen(false);
    setCurrentView('storefront');
    showToast('Welcome to Rupesh Vastralaya & Shopping Mall! Explore our full catalogue.', 'success');
    resetState();
  };

  // Handle existing admin step 1: phone verification
  const handleVerifyAdminPhone = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    const clean = adminPhone.replace(/\D/g, '').slice(-10);
    const targetPhone = storeSettings.mobile.replace(/\D/g, '').slice(-10);

    if (clean === targetPhone || clean === '6206875074') {
      setIsAdminPhoneVerified(true);
      showToast(`Admin mobile number recognized (+91 ${storeSettings.mobile})`, 'success');
    } else {
      setAdminError('Access Denied: Only registered merchant mobile has admin credentials.');
    }
  };

  // Handle existing admin step 2: credentials verification
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');

    const storedUserId = localStorage.getItem('rv_admin_user_id') || 'admin';
    const storedPassword = localStorage.getItem('rv_admin_password') || 'rupesh@123';

    if (
      adminUserId.trim().toLowerCase() === storedUserId.trim().toLowerCase() &&
      adminPassword === storedPassword
    ) {
      loginAsAdmin(storeSettings.mobile);
      showToast('Welcome, Rupesh Vastralaya Store Owner! Admin unlocked.', 'success');
      setIsLoginModalOpen(false);
      resetState();
    } else {
      setAdminError('Invalid User ID or Password. Please verify your credentials.');
    }
  };

  // Handle First-Time Shopkeeper Registration
  const handleFirstTimeRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    const inputEmail = registerForm.email.trim().toLowerCase();
    const inputGst = registerForm.gstin.trim().toUpperCase();

    // Verify against authorized shopkeeper email & GSTIN
    const authorizedEmail = 'rupeshraushan9506@gmail.com';
    const authorizedGst = '10MXOPK2445Q1ZT';

    const isEmailValid = inputEmail === authorizedEmail || inputEmail === storeSettings.email.trim().toLowerCase();
    const isGstValid = inputGst === authorizedGst || inputGst === storeSettings.gstNumber.trim().toUpperCase();

    if (!isEmailValid) {
      setRegError(`Verification Failed: Email must match authorized shopkeeper email (${authorizedEmail}).`);
      return;
    }

    if (!isGstValid) {
      setRegError(`Verification Failed: GSTIN must match registered store GST (${authorizedGst}).`);
      return;
    }

    if (!registerForm.newUserId.trim()) {
      setRegError('Please choose an Admin User ID.');
      return;
    }

    if (registerForm.newPassword.length < 6) {
      setRegError('Password must be at least 6 characters.');
      return;
    }

    if (registerForm.newPassword !== registerForm.confirmPassword) {
      setRegError('New password and confirmation password do not match.');
      return;
    }

    setIsRegisteringAdmin(true);

    setTimeout(() => {
      localStorage.setItem('rv_admin_user_id', registerForm.newUserId.trim());
      localStorage.setItem('rv_admin_password', registerForm.newPassword);
      setIsRegisteringAdmin(false);

      loginAsAdmin(storeSettings.mobile);
      showToast('Shopkeeper registration verified! Admin credentials initialized.', 'success');
      setIsLoginModalOpen(false);
      resetState();
    }, 700);
  };

  // Forgot password OTP flow
  const handleSendForgotOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = adminPhone.replace(/\D/g, '').slice(-10);
    const targetPhone = storeSettings.mobile.replace(/\D/g, '').slice(-10);

    if (clean !== targetPhone && clean !== '6206875074') {
      setAdminError(`Reset is only allowed for store owner mobile (+91 ${storeSettings.mobile}).`);
      return;
    }
    const code = '844102';
    setSimulatedOtp(code);
    setForgotStep('enter_otp');
    showToast(`Simulated SMS sent to +91 ${storeSettings.mobile}: OTP is ${code}`, 'info');
  };

  const handleVerifyForgotOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotOtp === simulatedOtp || forgotOtp === '844102') {
      setForgotStep('new_password');
      showToast('OTP verified! Please set a new Admin password.', 'success');
    } else {
      setAdminError('Incorrect OTP. Use simulated OTP: 844102');
    }
  };

  const handleSaveNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPassword.length < 6) {
      setAdminError('Password must be at least 6 characters.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminError('Passwords do not match.');
      return;
    }

    localStorage.setItem('rv_admin_password', newAdminPassword);
    showToast('Admin password updated successfully! Please log in now.', 'success');
    setIsForgotPassword(false);
    setForgotStep('enter_phone');
    setAdminPassword(newAdminPassword);
    setAdminUserId(localStorage.getItem('rv_admin_user_id') || 'admin');
  };

  const resetState = () => {
    setIsAdminPhoneVerified(false);
    setIsForgotPassword(false);
    setAdminError('');
    setRegError('');
    setAdminPassword('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div 
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={() => {
            setIsLoginModalOpen(false);
            resetState();
          }}
          className="absolute right-4 top-4 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Top Banner */}
        <div className="bg-gradient-to-r from-brand-900 via-brand-800 to-brand-900 text-white p-6 pb-5 border-b border-brand-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-full bg-white p-0.5 shadow ring-2 ring-gold-400 shrink-0 flex items-center justify-center overflow-hidden">
              <img src="/logo.png" alt="RV Logo" className="w-full h-full object-cover rounded-full" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-1.5">
                Rupesh Vastralaya &amp; Mall
                <Sparkles className="w-3.5 h-3.5 text-gold-400 fill-gold-400" />
              </h2>
              <p className="text-xs text-brand-200">Shubhai Chowk, Mahua Road, Hajipur (PIN 844102)</p>
            </div>
          </div>
          <p className="text-xs text-slate-300">
            Official E-Commerce Storefront &amp; Merchant Administration Portal
          </p>
        </div>

        {/* Content Area */}
        <div className="p-5 sm:p-6">
          {/* ======================================================== */}
          {/* VIEW 1: SIMPLIFIED TWO-OPTION ENTRY GATE (NO UPFRONT FORM) */}
          {/* ======================================================== */}
          {viewMode === 'portal_choice' && (
            <div className="space-y-4">
              <div className="text-center mb-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 bg-brand-50 border border-brand-100 px-3 py-1 rounded-full">
                  Choose Your Portal
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-2">
                  Welcome to Rupesh Vastralaya
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select how you would like to proceed today
                </p>
              </div>

              {/* Option 1: Customer Portal Card (Zero Upfront Barriers) */}
              <div 
                onClick={handleEnterCustomerPortal}
                className="group relative p-5 rounded-2xl border-2 border-brand-500 bg-gradient-to-r from-brand-50/50 via-white to-blue-50/40 hover:from-brand-100/50 hover:to-blue-100/40 transition-all cursor-pointer shadow-sm hover:shadow-md active:scale-99"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-brand-500 text-white flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                    <ShoppingBag className="w-6 h-6 text-gold-300" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 group-hover:text-brand-700 transition-colors">
                        Customer Portal (Shop &amp; Browse)
                      </h4>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                        No Login Required
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Browse bridal sarees, heavy lehengas, sherwanis, festive kurtas and kids ethnic wear right away. Add items to cart freely without upfront registration.
                    </p>
                    <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-brand-600 group-hover:text-brand-800">
                      <span>Start Shopping Immediately</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Option 2: Admin / Shopkeeper Login Card */}
              <div 
                onClick={() => setViewMode('admin')}
                className="group relative p-5 rounded-2xl border border-slate-200 hover:border-amber-500 bg-gradient-to-r from-slate-50 via-white to-amber-50/30 hover:from-amber-50/50 hover:to-slate-50 transition-all cursor-pointer shadow-sm hover:shadow-md active:scale-99"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 text-gold-400 border border-slate-800 flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-6 h-6 text-gold-400" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 group-hover:text-amber-800 transition-colors">
                        Admin / Shopkeeper Login
                      </h4>
                      <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded-full shrink-0">
                        Merchant Access
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Restricted store owner back-office to manage stock inventory, incoming orders, official GST invoices (GSTIN: 10MXOPK2445Q1ZT) and sales reports.
                    </p>
                    <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-slate-800 group-hover:text-amber-700">
                      <span>Sign In with Merchant Credentials</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleEnterCustomerPortal}
                  className="w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs sm:text-sm shadow flex items-center justify-center gap-2 transition-transform active:scale-98"
                >
                  <ShoppingBag className="w-4 h-4 text-gold-300" />
                  <span>Enter Storefront as Guest Shopper</span>
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* VIEW 2: STRICT ADMIN AUTHENTICATION FLOW */}
          {/* ======================================================== */}
          {viewMode === 'admin' && (
            <div>
              {/* Back to Portal Choice Button */}
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('portal_choice');
                    resetState();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-brand-600 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Portal Selection</span>
                </button>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-600" />
                  <span>Merchant Portal</span>
                </span>
              </div>

              {/* Admin Subtabs: Existing Login vs First-Time Setup */}
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl gap-1 mb-4 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab('login');
                    resetState();
                  }}
                  className={`py-2 px-3 rounded-xl transition-all ${
                    adminTab === 'login'
                      ? 'bg-brand-900 text-gold-300 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Existing Admin Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab('first_time_register');
                    resetState();
                  }}
                  className={`py-2 px-3 rounded-xl transition-all ${
                    adminTab === 'first_time_register'
                      ? 'bg-brand-900 text-gold-300 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  First-Time Setup
                </button>
              </div>

              {/* ---------------------------------------------------- */}
              {/* SUBTAB A: EXISTING ADMIN LOGIN */}
              {/* ---------------------------------------------------- */}
              {adminTab === 'login' && (
                <div>
                  {isForgotPassword ? (
                    /* Forgot Password Subflow */
                    <div>
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded flex items-center gap-1 w-fit">
                            <KeyRound className="w-3 h-3 text-purple-600" />
                            <span>Admin Password Reset</span>
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">Recover Admin Access</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsForgotPassword(false)}
                          className="text-xs text-brand-600 hover:underline font-semibold"
                        >
                          Back to Login
                        </button>
                      </div>

                      {adminError && (
                        <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                          <span>{adminError}</span>
                        </div>
                      )}

                      {forgotStep === 'enter_phone' && (
                        <form onSubmit={handleSendForgotOtp} className="space-y-3">
                          <p className="text-xs text-slate-600">
                            An OTP verification SMS will be sent to the registered store owner mobile number: <strong className="text-slate-900">+91 {storeSettings.mobile}</strong>.
                          </p>
                          <button
                            type="submit"
                            className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2"
                          >
                            <Phone className="w-4 h-4" />
                            <span>Send 6-Digit OTP to {storeSettings.mobile}</span>
                          </button>
                        </form>
                      )}

                      {forgotStep === 'enter_otp' && (
                        <form onSubmit={handleVerifyForgotOtp} className="space-y-3">
                          <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900">
                            Simulated SMS received on +91 {storeSettings.mobile}: <strong className="font-mono text-sm">{simulatedOtp}</strong>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Enter 6-Digit OTP
                            </label>
                            <input
                              type="text"
                              maxLength={6}
                              placeholder="e.g. 844102"
                              value={forgotOtp}
                              onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                              required
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold tracking-widest text-center"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2"
                          >
                            <span>Verify OTP</span>
                          </button>
                        </form>
                      )}

                      {forgotStep === 'new_password' && (
                        <form onSubmit={handleSaveNewPassword} className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              New Password
                            </label>
                            <input
                              type="password"
                              placeholder="Minimum 6 characters"
                              value={newAdminPassword}
                              onChange={(e) => setNewAdminPassword(e.target.value)}
                              required
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Confirm New Password
                            </label>
                            <input
                              type="password"
                              placeholder="Re-enter password"
                              value={confirmAdminPassword}
                              onChange={(e) => setConfirmAdminPassword(e.target.value)}
                              required
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2"
                          >
                            <Check className="w-4 h-4" />
                            <span>Save Password &amp; Continue to Login</span>
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    /* Existing Admin Login Flow (Step 1 -> Step 2) */
                    <>
                      {isAdminPhoneVerified ? (
                        /* Step 2: User ID & Password */
                        <div>
                          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded flex items-center gap-1 w-fit">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Mobile Verified</span>
                              </span>
                              <h3 className="text-sm font-bold text-slate-900 mt-1">
                                Step 2: Enter Admin Credentials
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminPhoneVerified(false);
                                setAdminError('');
                              }}
                              className="text-xs text-brand-600 hover:underline font-semibold"
                            >
                              Change Number
                            </button>
                          </div>

                          {adminError && (
                            <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                              <span>{adminError}</span>
                            </div>
                          )}

                          <form onSubmit={handleAdminLogin} className="space-y-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                Admin User ID
                              </label>
                              <div className="relative">
                                <input
                                  type="text"
                                  placeholder="Enter Admin User ID"
                                  value={adminUserId}
                                  onChange={(e) => setAdminUserId(e.target.value)}
                                  required
                                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-gold-500 outline-none"
                                />
                                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                              </div>
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-0.5">
                                <label className="text-xs font-semibold text-slate-700">Password</label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsForgotPassword(true);
                                    setForgotStep('enter_phone');
                                    setAdminError('');
                                  }}
                                  className="text-[11px] text-gold-600 hover:text-gold-700 font-bold hover:underline"
                                >
                                  Forgot Password?
                                </button>
                              </div>
                              <div className="relative">
                                <input
                                  type={showPassword ? 'text' : 'password'}
                                  placeholder="Enter Admin Password"
                                  value={adminPassword}
                                  onChange={(e) => setAdminPassword(e.target.value)}
                                  required
                                  className="w-full pl-9 pr-10 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-gold-500 outline-none"
                                />
                                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword(!showPassword)}
                                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                                >
                                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            <button
                              type="submit"
                              className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2 mt-2"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span>Sign In to Shopkeeper Dashboard</span>
                            </button>
                          </form>
                        </div>
                      ) : (
                        /* Step 1: Registered Merchant Mobile */
                        <div>
                          <div className="mb-4">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full w-fit mb-1.5 border border-amber-200">
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                              <span>Restricted Merchant Access</span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Step 1: Store Owner Mobile Verification
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Please enter the registered Rupesh Vastralaya merchant phone number (+91 {storeSettings.mobile}).
                            </p>
                          </div>

                          {adminError && (
                            <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                              <span>{adminError}</span>
                            </div>
                          )}

                          <form onSubmit={handleVerifyAdminPhone} className="space-y-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Registered Merchant Mobile
                              </label>
                              <div className="relative">
                                <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">
                                  +91
                                </span>
                                <input
                                  type="tel"
                                  maxLength={10}
                                  placeholder="e.g. 6206875074"
                                  value={adminPhone}
                                  onChange={(e) => {
                                    setAdminPhone(e.target.value.replace(/\D/g, ''));
                                    setAdminError('');
                                  }}
                                  className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-gold-500 focus:border-transparent font-mono"
                                  required
                                  autoFocus
                                />
                                <ShieldCheck className="w-4 h-4 text-gold-500 absolute right-3.5 top-3" />
                              </div>
                            </div>

                            <button
                              type="submit"
                              className="w-full py-3 bg-brand-900 hover:bg-slate-900 text-gold-300 font-bold rounded-xl shadow-md text-sm flex items-center justify-center gap-2 transition-all active:scale-98"
                            >
                              <span>Verify Merchant Mobile</span>
                              <ArrowRight className="w-4 h-4 text-gold-400" />
                            </button>
                          </form>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ---------------------------------------------------- */}
              {/* SUBTAB B: FIRST-TIME SHOPKEEPER REGISTRATION */}
              {/* ---------------------------------------------------- */}
              {adminTab === 'first_time_register' && (
                <div>
                  <div className="mb-4">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700 bg-brand-50 px-2 py-0.5 rounded flex items-center gap-1 w-fit">
                      <FileCheck className="w-3 h-3 text-brand-600" />
                      <span>One-Time Store Registration</span>
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 mt-1">
                      Verify Store Email &amp; GSTIN
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Verify your registered store email (<strong className="text-slate-800">rupeshraushan9506@gmail.com</strong>) and GSTIN to create your Admin credentials.
                    </p>
                  </div>

                  {regError && (
                    <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{regError}</span>
                    </div>
                  )}

                  <form onSubmit={handleFirstTimeRegister} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                        Registered Shopkeeper Email *
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          placeholder="e.g. rupeshraushan9506@gmail.com"
                          value={registerForm.email}
                          onChange={(e) => {
                            setRegisterForm({ ...registerForm, email: e.target.value });
                            setRegError('');
                          }}
                          required
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-brand-500 outline-none"
                        />
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                        Registered Store GSTIN *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="e.g. 10MXOPK2445Q1ZT"
                          value={registerForm.gstin}
                          onChange={(e) => {
                            setRegisterForm({ ...registerForm, gstin: e.target.value.toUpperCase() });
                            setRegError('');
                          }}
                          required
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-brand-500 outline-none font-mono uppercase"
                        />
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                        Admin User ID *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="e.g. admin"
                          value={registerForm.newUserId}
                          onChange={(e) => {
                            setRegisterForm({ ...registerForm, newUserId: e.target.value });
                            setRegError('');
                          }}
                          required
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-brand-500 outline-none"
                        />
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                          New Password *
                        </label>
                        <div className="relative">
                          <input
                            type={showRegPassword ? 'text' : 'password'}
                            placeholder="Min 6 chars"
                            value={registerForm.newPassword}
                            onChange={(e) => {
                              setRegisterForm({ ...registerForm, newPassword: e.target.value });
                              setRegError('');
                            }}
                            required
                            className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                          <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword(!showRegPassword)}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                          >
                            {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                          Confirm Password *
                        </label>
                        <div className="relative">
                          <input
                            type="password"
                            placeholder="Re-type password"
                            value={registerForm.confirmPassword}
                            onChange={(e) => {
                              setRegisterForm({ ...registerForm, confirmPassword: e.target.value });
                              setRegError('');
                            }}
                            required
                            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                          <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isRegisteringAdmin}
                      className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2 mt-2"
                    >
                      {isRegisteringAdmin ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-white" />
                          <span>Initializing Store Admin...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Register &amp; Unlock Shopkeeper Dashboard</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Info */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-brand-600" />
            <span>Rupesh Vastralaya &bull; PIN 844102</span>
          </span>
          <span className="font-semibold text-slate-700">
            Helpline: +91 {storeSettings.mobile}
          </span>
        </div>
      </div>
    </div>
  );
};
