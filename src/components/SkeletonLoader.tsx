import styles from './SkeletonLoader.module.css';

export function DashboardSkeleton() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <div className={`${styles.shimmer} ${styles.logoSkeleton}`} />
          <div className={`${styles.shimmer} ${styles.pillSkeleton}`} />
        </div>
      </header>
      <main className={`container ${styles.main}`}>
        <div className={styles.titleRow}>
          <div className={`${styles.shimmer} ${styles.titleSkeleton}`} />
          <div className={`${styles.shimmer} ${styles.btnSkeleton}`} />
        </div>
        <div className={styles.metricsGrid}>
          <div className={`${styles.shimmer} ${styles.metricCardSkeleton}`} />
          <div className={`${styles.shimmer} ${styles.metricCardSkeleton}`} />
          <div className={`${styles.shimmer} ${styles.metricCardSkeleton}`} />
          <div className={`${styles.shimmer} ${styles.metricCardSkeleton}`} />
        </div>
        <div className={`${styles.shimmer} ${styles.panelSkeleton}`} />
        <div className={`${styles.shimmer} ${styles.panelSkeleton}`} />
      </main>
    </div>
  );
}

export function AuthCardSkeleton() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <div className={`${styles.shimmer} ${styles.logoSkeleton}`} />
        </div>
      </header>
      <div className={styles.authCenter}>
        <div className={`${styles.shimmer} ${styles.authCardSkeleton}`} />
      </div>
    </div>
  );
}
