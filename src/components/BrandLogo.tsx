import Image from 'next/image';
import Link from 'next/link';
import styles from './BrandLogo.module.css';

interface BrandLogoProps {
  href?: string;
  size?: 'sm' | 'md';
}

export function BrandLogo({ href = '/', size = 'md' }: BrandLogoProps) {
  const dimension = size === 'sm' ? 32 : 36;

  return (
    <Link href={href} prefetch={true} className={`${styles.logoLink} ${size === 'sm' ? styles.sm : ''}`}>
      <Image
        src="/logo.png"
        alt="Gym KhataBook logo"
        width={dimension}
        height={dimension}
        className={styles.logoImg}
        priority
      />
      <span className={styles.wordmark}>
        Gym <span className={styles.accent}>KhataBook</span>
      </span>
    </Link>
  );
}
