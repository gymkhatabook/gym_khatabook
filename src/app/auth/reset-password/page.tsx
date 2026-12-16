import { Suspense } from 'react';
import { ResetPasswordClient } from '@/components/ResetPasswordClient';

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#A1A1AA',
          }}
        >
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordClient />
    </Suspense>
  );
}
