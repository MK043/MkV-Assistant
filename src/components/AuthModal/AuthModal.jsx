import React, { useState } from 'react';
import { X, CheckCircle2, Lock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import styles from './AuthModal.module.css';

export default function AuthModal() {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    handleLogin,
    handleRegister,
    handleOAuthLogin,
    handleForgotPassword,
    isAuthLoading,
    authError,
    clearAuthError,
    backendInfo,
  } = useApp();
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [displayName, setDisplayName] = useState('Михайло Багин');
  const [email, setEmail] = useState('mykhailo.bahyn@student.uzhnu.edu.ua');
  const [token, setToken] = useState('mkv_live_token_sec_991823');
  const [rememberMe, setRememberMe] = useState(true);
  const [resetSent, setResetSent] = useState(false);

  if (!isAuthModalOpen) return null;

  const isRegister = authMode === 'register';

  const handleClose = () => {
    clearAuthError();
    setIsAuthModalOpen(false);
  };

  const handleModeSwitch = (nextMode) => {
    clearAuthError();
    setResetSent(false);
    setAuthMode(nextMode);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isRegister) {
        await handleRegister(email, token, displayName);
      } else {
        await handleLogin(email, token);
      }
    } catch {
      // Error state is handled centrally by useAuth hook
    }
  };

  const handleOAuth = async (provider) => {
    try {
      await handleOAuthLogin(provider);
    } catch {
      // Error state is handled centrally by useAuth hook
    }
  };

  const handleForgot = async () => {
    try {
      await handleForgotPassword(email);
      setResetSent(true);
      setTimeout(() => setResetSent(false), 4000);
    } catch {
      // Error state is handled centrally by useAuth hook
    }
  };

  return (
    <div className={styles.overlay} onClick={handleClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button type="button" className={styles.closeBtn} onClick={handleClose}>
          <X size={18} />
        </button>

        <div className={styles.logoBadge}>MkV</div>
        <h2 className={styles.title}>
          {isRegister ? 'Реєстрація в MkV CRM' : 'Вхід до робочого кабінету'}
        </h2>
        <p className={styles.subtitle}>
          Платформа управління рекламою Meta Ads та TikTok Ads • {backendInfo?.label || 'Firebase'}
        </p>

        <div className={styles.modeTabs}>
          <button
            type="button"
            className={`${styles.modeTab} ${!isRegister ? styles.modeTabActive : ''}`}
            onClick={() => handleModeSwitch('login')}
          >
            Вхід (Sign In)
          </button>
          <button
            type="button"
            className={`${styles.modeTab} ${isRegister ? styles.modeTabActive : ''}`}
            onClick={() => handleModeSwitch('register')}
          >
            Реєстрація (Sign Up)
          </button>
        </div>

        <div className={styles.socialButtons}>
          <button
            type="button"
            className={styles.googleBtn}
            disabled={isAuthLoading}
            onClick={() => handleOAuth('Google')}
          >
            <strong>G</strong> Увійти через Google (Firebase Auth)
          </button>
        </div>

        <div className={styles.divider}>
          <span>АБО ЧЕРЕЗ EMAIL ТА ПАРОЛЬ</span>
        </div>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className={styles.formGroup}>
              <label className={styles.label}>ІМ&apos;Я СПЕЦІАЛІСТА</label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  required
                  className={styles.input}
                  value={displayName}
                  onChange={(e) => {
                    clearAuthError();
                    setDisplayName(e.target.value);
                  }}
                />
              </div>
            </div>
          )}

          <div className={styles.formGroup}>
            <label className={styles.label}>РОБОЧА ЕЛЕКТРОННА ПОШТА</label>
            <div className={styles.inputWrapper}>
              <input
                type="email"
                required
                className={styles.input}
                value={email}
                onChange={(e) => {
                  clearAuthError();
                  setEmail(e.target.value);
                }}
              />
              <CheckCircle2 size={16} className={styles.validIcon} />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>ПАРОЛЬ (МІНІМУМ 6 СИМВОЛІВ)</label>
            <div className={styles.inputWrapper}>
              <input
                type="password"
                required
                className={styles.input}
                value={token}
                onChange={(e) => {
                  clearAuthError();
                  setToken(e.target.value);
                }}
              />
            </div>
          </div>

          <div className={styles.rememberRow}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Запам&apos;ятати мене на цьому пристрої</span>
            </label>
            {!isRegister && (
              <span
                className={styles.forgotLink}
                onClick={handleForgot}
                role="button"
                tabIndex={0}
              >
                Забули пароль?
              </span>
            )}
          </div>

          {authError && <div className={styles.errorBanner}>{authError}</div>}

          {resetSent && (
            <div className={styles.successBanner}>
              ✓ Посилання для відновлення пароля надіслано через Firebase Auth
            </div>
          )}

          <button type="submit" className={styles.submitBtn} disabled={isAuthLoading}>
            {isAuthLoading
              ? 'Звернення до Firebase Auth...'
              : isRegister
                ? 'Створити акаунт у Firebase'
                : 'Увійти до панелі таргетолога'}
          </button>
        </form>

        <div className={styles.securityNote}>
          <Lock size={12} />
          <span>Firebase Authentication + Cloud Firestore • ФІТ УжНУ 2026</span>
        </div>
      </div>
    </div>
  );
}
