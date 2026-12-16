'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './FaqAccordion.module.css';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Is Gym KhataBook really free to start?',
    answer:
      'Yes. You can register your gym in under 2 minutes and add up to 5 members completely free with full access to monthly revenue metrics, exact expiry tracking, and 1-click WhatsApp reminders.',
  },
  {
    question: 'What happens when I add my 6th member?',
    answer:
      'When you are ready to add your 6th member, you unlock the Pro Plan for ₹199 for 30 days via Razorpay (UPI, cards, or netbanking). Once verified, unlimited members unlock immediately.',
  },
  {
    question: 'How do 1-click WhatsApp reminders work?',
    answer:
      'Any active member whose plan expires within the next 5 days (including today) appears in your 5-Day Expiring list. Clicking "Send Reminder" opens WhatsApp with a pre-filled renewal message containing the member name, days remaining, your gym name, and renewal amount, and marks the button as "Sent ✓".',
  },
  {
    question: 'How are membership expiry dates calculated?',
    answer:
      'Gym KhataBook uses exact calendar months—not a fixed 30 days—for your members. For example, a 1-month plan starting on 15 Jan expires on 15 Feb, and a 3-month plan expires on 15 Apr.',
  },
  {
    question: 'Will I lose old member data if a member expires or leaves?',
    answer:
      'Never. Gym KhataBook keeps permanent member history. You can deactivate or archive members without deleting their records, and search any past member by name or WhatsApp number years later.',
  },
  {
    question: 'What happens after my 30-day ₹199 Pro plan ends?',
    answer:
      'All your member records and revenue history stay completely safe. Dashboard access pauses until you complete the ₹199 renewal via Razorpay, after which your 30-day unlimited access resumes instantly.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className={styles.list}>
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.question} className={styles.item}>
            <button
              type="button"
              className={styles.trigger}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
            >
              <span className={styles.question}>{item.question}</span>
              <ChevronDown
                size={18}
                className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`}
              />
            </button>
            {isOpen && <div className={styles.answer}>{item.answer}</div>}
          </div>
        );
      })}
    </div>
  );
}
