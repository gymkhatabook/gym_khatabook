import Link from 'next/link';
import {
  ArrowRight,
  BookX,
  CalendarClock,
  Check,
  ClockAlert,
  IndianRupee,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { FaqAccordion } from '@/components/FaqAccordion';
import styles from './page.module.css';

const PAIN_POINTS = [
  {
    icon: BookX,
    title: 'Messy paper registers',
    description:
      'Pages tear, ink fades, and flipping through months of entries to check who paid takes forever.',
  },
  {
    icon: ClockAlert,
    title: 'Forgetting member renewals',
    description:
      'Without a 5-day expiry alert, active members keep working out weeks after their plan ended.',
  },
  {
    icon: MessageCircle,
    title: 'Manually typing WhatsApp texts',
    description:
      'Writing member names, expiry days, and payable fees one-by-one every evening wastes your time.',
  },
  {
    icon: WalletCards,
    title: 'Members slipping past expiry',
    description:
      'No clear list of expiring and expired members means lost monthly revenue you already earned.',
  },
];

const CORE_FEATURES = [
  {
    icon: MessageCircle,
    accent: 'whatsapp' as const,
    title: '1-Click WhatsApp Reminders',
    description:
      'Send a pre-filled WhatsApp renewal reminder with the member’s name, exact days left, gym name, and ₹ renewal fee—then track it with a "Sent ✓" badge.',
  },
  {
    icon: Users,
    accent: 'orange' as const,
    title: 'Track All Members & Payment History',
    description:
      'Record joining fee, renewal amount, address, and plan duration. Your member ledger stays permanent so old members can always be renewed anytime.',
  },
  {
    icon: IndianRupee,
    accent: 'orange' as const,
    title: 'Monthly Revenue & Expiry Tracking',
    description:
      'See current calendar-month collections, active members, 5-day expiring alerts, and expired counts at a glance with exact calendar-month expiry dates.',
  },
  {
    icon: Search,
    accent: 'orange' as const,
    title: 'Instant Name & Phone Search',
    description:
      'Find any active, expired, or archived member in under a second by typing their name or 10-digit WhatsApp number.',
  },
];

export default function LandingPage() {
  return (
    <div className={styles.page}>
      {/* Sticky Top Navbar */}
      <header className={styles.navbar}>
        <div className={`container ${styles.navInner}`}>
          <BrandLogo href="/" />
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
            <Link href="/auth?mode=login" className={styles.navSignIn}>
              Sign In
            </Link>
            <Link href="/auth?mode=register" className="btnPrimary">
              Start Free
            </Link>
          </nav>
          <div className={styles.navMobileActions}>
            <Link href="/auth?mode=register" className={`btnPrimary ${styles.mobileCta}`}>
              Start Free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className={styles.hero}>
          <div className={`container ${styles.heroContainer}`}>
            <div className={styles.heroContent}>
              <div className={styles.whatsappPill}>
                <MessageCircle size={15} />
                <span>1-Click WhatsApp Fee Reminders Built-In</span>
              </div>

              <h1 className={styles.heroTitle}>
                Stop using registers to manage your gym
              </h1>

              <p className={styles.heroSubtitle}>
                Your digital khata for gym owners. Track every member, monthly revenue, and
                exact calendar-month expiry dates—and send 1-click WhatsApp renewal reminders
                in seconds.
              </p>

              <div className={styles.heroActions}>
                <Link href="/auth?mode=register" className={`btnPrimary ${styles.heroPrimaryBtn}`}>
                  <span>Start Free</span>
                  <ArrowRight size={18} />
                </Link>
                <Link href="/auth?mode=login" className={`btnSecondary ${styles.heroSecondaryBtn}`}>
                  Sign In to Dashboard
                </Link>
              </div>

              <div className={styles.highlights}>
                <div className={styles.highlightItem}>
                  <span className={styles.highlightValue}>2 min</span>
                  <span className={styles.highlightLabel}>Quick setup</span>
                </div>
                <div className={styles.highlightDivider} />
                <div className={styles.highlightItem}>
                  <span className={styles.highlightValue}>5 Free</span>
                  <span className={styles.highlightLabel}>Members to start</span>
                </div>
                <div className={styles.highlightDivider} />
                <div className={styles.highlightItem}>
                  <span className={styles.highlightValue}>₹199 / 30 days</span>
                  <span className={styles.highlightLabel}>Unlimited members</span>
                </div>
              </div>
            </div>

            {/* Live Dashboard Preview Card */}
            <div className={styles.previewWrapper} aria-label="Gym KhataBook dashboard preview">
              <div className={`card ${styles.previewCard}`}>
                <div className={styles.previewHeader}>
                  <div>
                    <div className={styles.previewGymName}>Iron Pulse Fitness</div>
                    <div className={styles.previewSub}>Owner Dashboard • Live Khata</div>
                  </div>
                  <span className={styles.previewBadge}>Pro Active</span>
                </div>

                <div className={styles.previewMetrics}>
                  <div className={styles.previewMetricBox}>
                    <span className={styles.previewMetricLabel}>Monthly Revenue</span>
                    <span className={styles.previewMetricVal}>₹48,500</span>
                  </div>
                  <div className={styles.previewMetricBox}>
                    <span className={styles.previewMetricLabel}>Active Members</span>
                    <span className={styles.previewMetricVal}>114</span>
                  </div>
                  <div className={styles.previewMetricBox}>
                    <span className={styles.previewMetricLabel}>Expiring (5 Days)</span>
                    <span className={`${styles.previewMetricVal} ${styles.orangeText}`}>6</span>
                  </div>
                  <div className={styles.previewMetricBox}>
                    <span className={styles.previewMetricLabel}>Expired</span>
                    <span className={styles.previewMetricVal}>12</span>
                  </div>
                </div>

                <div className={styles.previewListHeader}>
                  <span>Expiring in 5 Days</span>
                  <span className={styles.previewHint}>1-Click Reminder</span>
                </div>

                <div className={styles.previewRows}>
                  <div className={styles.previewRow}>
                    <div>
                      <div className={styles.memberName}>Rohan Sharma</div>
                      <div className={styles.memberMeta}>Expires in 2 days • ₹1,200 due</div>
                    </div>
                    <span className="btnWhatsApp">
                      <MessageCircle size={14} />
                      <span>Send Reminder</span>
                    </span>
                  </div>
                  <div className={styles.previewRow}>
                    <div>
                      <div className={styles.memberName}>Vikram Patel</div>
                      <div className={styles.memberMeta}>Expires in 4 days • ₹3,000 due</div>
                    </div>
                    <span className="btnWhatsAppSent">Sent ✓</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pain Points Section */}
        <section className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>Sound familiar?</span>
              <h2 className={styles.sectionTitle}>
                Running a gym is hard enough without register headaches
              </h2>
              <p className={styles.sectionSubtitle}>
                Paper notebooks were never built to remind you whose membership expires tomorrow.
              </p>
            </div>

            <div className={styles.grid4}>
              {PAIN_POINTS.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className={`card ${styles.infoCard}`}>
                    <div className={styles.iconBadge}>
                      <Icon size={20} />
                    </div>
                    <h3 className={styles.cardTitle}>{item.title}</h3>
                    <p className={styles.cardDesc}>{item.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Core Features Showcase */}
        <section id="features" className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>Built for Indian Gym Owners</span>
              <h2 className={styles.sectionTitle}>
                Everything you need to collect fees on time
              </h2>
              <p className={styles.sectionSubtitle}>
                Simple, focused member & payment management—zero clutter, zero complicated setup.
              </p>
            </div>

            <div className={styles.grid2}>
              {CORE_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article key={feature.title} className={`card ${styles.featureCard}`}>
                    <div
                      className={`${styles.iconBadge} ${
                        feature.accent === 'whatsapp' ? styles.whatsappIconBadge : ''
                      }`}
                    >
                      <Icon size={22} />
                    </div>
                    <h3 className={styles.featureTitle}>{feature.title}</h3>
                    <p className={styles.featureDesc}>{feature.description}</p>
                  </article>
                );
              })}
            </div>

            {/* Exact Reminder Template Preview */}
            <div className={`card ${styles.templateBanner}`}>
              <div className={styles.templateInfo}>
                <div className={styles.templateBadge}>
                  <CalendarClock size={15} />
                  <span>Exact Calendar-Month Expiry + Pre-filled WhatsApp</span>
                </div>
                <h3 className={styles.templateTitle}>
                  Clear, polite renewal reminders in one tap
                </h3>
                <p className={styles.templateText}>
                  If a member joins on 15 Jan for 1 month, their expiry is 15 Feb. Five days
                  before expiry, click once to open WhatsApp with the exact renewal message ready.
                </p>
              </div>
              <div className={styles.templateMock}>
                <div className={styles.chatBubble}>
                  <p>
                    Dear <strong>Rohan Sharma</strong>, your gym membership is going to expire
                    within <strong>3</strong> days, so renew your membership to be a part of{' '}
                    <strong>Iron Pulse Fitness</strong>.
                  </p>
                  <p>Membership payable amount: ₹1200</p>
                  <p>Thank you</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Pricing Section */}
        <section id="pricing" className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>Simple Transparent Pricing</span>
              <h2 className={styles.sectionTitle}>Start free. Upgrade only when you grow.</h2>
              <p className={styles.sectionSubtitle}>
                No hidden setup charges, no per-SMS fees, no long-term lock-in.
              </p>
            </div>

            <div className={styles.pricingGrid}>
              {/* Free Starter */}
              <div className={`card ${styles.pricingCard}`}>
                <div className={styles.planHeader}>
                  <span className={styles.planName}>Free Starter</span>
                  <div className={styles.planPriceRow}>
                    <span className={styles.planPrice}>₹0</span>
                    <span className={styles.planPeriod}>forever for up to 5 members</span>
                  </div>
                </div>
                <ul className={styles.planList}>
                  <li>
                    <Check size={17} className={styles.checkOrange} />
                    <span>Up to 5 gym members</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkOrange} />
                    <span>1-click WhatsApp expiry reminders</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkOrange} />
                    <span>Exact calendar-month expiry tracking</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkOrange} />
                    <span>Monthly revenue & search history</span>
                  </li>
                </ul>
                <Link href="/auth?mode=register" className={`btnSecondary ${styles.planBtn}`}>
                  Start Free Now
                </Link>
              </div>

              {/* Pro Plan */}
              <div className={`card ${styles.pricingCard} ${styles.pricingCardFeatured}`}>
                <div className={styles.popularBadge}>
                  <Sparkles size={13} />
                  <span>Most Popular</span>
                </div>
                <div className={styles.planHeader}>
                  <span className={styles.planName}>Pro Plan</span>
                  <div className={styles.planPriceRow}>
                    <span className={styles.planPrice}>₹199</span>
                    <span className={styles.planPeriod}>/ 30 days</span>
                  </div>
                </div>
                <ul className={styles.planList}>
                  <li>
                    <Check size={17} className={styles.checkWhatsapp} />
                    <span>Unlimited gym members</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkWhatsapp} />
                    <span>Unlimited 1-click WhatsApp reminders</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkWhatsapp} />
                    <span>Permanent member & payment history</span>
                  </li>
                  <li>
                    <Check size={17} className={styles.checkWhatsapp} />
                    <span>Instant Razorpay UPI / Card activation</span>
                  </li>
                </ul>
                <Link href="/auth?mode=register" className={`btnPrimary ${styles.planBtn}`}>
                  Start Free, Upgrade at 6th Member
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>FAQ</span>
              <h2 className={styles.sectionTitle}>Common questions answered</h2>
            </div>
            <FaqAccordion />
          </div>
        </section>

        {/* Bottom CTA */}
        <section className={styles.bottomCtaSection}>
          <div className="container">
            <div className={`card ${styles.bottomCtaCard}`}>
              <div className={styles.ctaShield}>
                <ShieldCheck size={20} />
                <span>Ready in 2 minutes • No credit card needed</span>
              </div>
              <h2 className={styles.bottomCtaTitle}>
                Replace your gym register today
              </h2>
              <p className={styles.bottomCtaSub}>
                Create your Gym KhataBook account, add your first 5 members free, and never miss
                a renewal payment again.
              </p>
              <div className={styles.bottomCtaActions}>
                <Link href="/auth?mode=register" className="btnPrimary">
                  <span>Create Free Gym Account</span>
                  <ArrowRight size={18} />
                </Link>
                <Link href="/auth?mode=login" className="btnSecondary">
                  Sign In to Dashboard
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <BrandLogo href="/" size="sm" />
          <p className={styles.footerCopy}>
            © 2026 Gym KhataBook. Digital Member &amp; Fee Khata for Gyms.
          </p>
          <div className={styles.footerLinks}>
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <Link href="/auth">Login / Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
