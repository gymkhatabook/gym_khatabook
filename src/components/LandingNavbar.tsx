'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Info, LogIn, Menu, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import styles from './LandingNavbar.module.css';

export function LandingNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Lock body scroll and support Escape key while popup is open (backdrop click is intentionally blocked)
  useEffect(() => {
    if (!menuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  function openMenu() {
    setAboutOpen(false);
    setMenuOpen(true);
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <>
      <header className={styles.navbar}>
        <div className={`container ${styles.navInner}`}>
          <BrandLogo href="/" />
          <div className={styles.navRight}>
            <nav className={styles.navLinks} aria-label="Primary navigation">
              <a href="#features" className={styles.navLink}>
                Features
              </a>
              <a href="#pricing" className={styles.navLink}>
                Pricing
              </a>
              <a href="#faq" className={styles.navLink}>
                FAQ
              </a>
            </nav>

            <button
              type="button"
              onClick={openMenu}
              className={styles.menuBtn}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Gym KhataBook Navigation Menu"
        >
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <div className={styles.modalBrand}>
                <Image
                  src="/logo.png"
                  alt="Gym KhataBook logo"
                  width={32}
                  height={32}
                  className={styles.modalLogo}
                  priority
                />
                <span>
                  Gym <span className={styles.brandAccent}>KhataBook</span>
                </span>
              </div>

              <button
                type="button"
                onClick={closeMenu}
                className={styles.closeBtn}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.menuList}>
              <Link
                href="/auth?tab=login"
                prefetch={true}
                onClick={closeMenu}
                className={styles.menuItem}
              >
                <span className={styles.menuItemLeft}>
                  <span className={styles.menuItemIcon}>
                    <LogIn size={17} />
                  </span>
                  <span>Home / Login</span>
                </span>
                <ChevronRight size={17} className={styles.menuItemChevron} />
              </Link>

              <Link
                href="/super-admin"
                prefetch={true}
                onClick={closeMenu}
                className={styles.menuItem}
              >
                <span className={styles.menuItemLeft}>
                  <span className={`${styles.menuItemIcon} ${styles.menuItemIconAdmin}`}>
                    <ShieldCheck size={17} />
                  </span>
                  <span>Super Admin View</span>
                </span>
                <ChevronRight size={17} className={styles.menuItemChevron} />
              </Link>

              <button
                type="button"
                onClick={() => setAboutOpen((prev) => !prev)}
                className={styles.menuItem}
                aria-expanded={aboutOpen}
              >
                <span className={styles.menuItemLeft}>
                  <span className={`${styles.menuItemIcon} ${styles.menuItemIconInfo}`}>
                    <Info size={17} />
                  </span>
                  <span>About Us</span>
                </span>
                <ChevronDown
                  size={17}
                  className={`${styles.menuItemChevron} ${
                    aboutOpen ? styles.menuItemChevronOpen : ''
                  }`}
                />
              </button>

              {aboutOpen && (
                <div className={styles.aboutPanel}>
                  <h3 className={styles.aboutHeading}>About Gym KhataBook</h3>
                  <p className={styles.aboutText}>
                    Gym KhataBook makes managing your gym simple and easy. Keep track of members,
                    fees, payments, and renewals — all in one place.
                  </p>
                  <p className={styles.aboutText}>
                    No more registers or confusing records. Just an easy way to manage your gym
                    and focus on helping your members get stronger.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
