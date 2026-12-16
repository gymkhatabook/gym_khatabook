import Link from 'next/link';
import { Dumbbell } from 'lucide-react';
import styles from './BrandLogo.module.css';

interface BrandLogoProps {
  href?: string;
  size?: 'sm' | 'md';
}

export function BrandLogo({ href = '/', size = 'md' }: BrandLogoProps) {
  return (
    <Link href={href} className={`${styles.logoLink} ${size === 'sm' ? styles.sm : ''}`}>
      <span className={styles.iconBox} aria-hidden="true">
        <Dumbbell size={size === 'sm' ? 18 : 20} strokeWidth={2.4} />
      </span>
      <span className={styles.wordmark}>
        Gym <span className={styles.accent}>KhataBook</span>
      </span>
    </Link>
  );
}
