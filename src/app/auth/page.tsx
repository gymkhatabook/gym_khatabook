import { Suspense } from 'react';
import { AuthClient } from '@/components/AuthClient';

export default function AuthPage() {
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
          Loading authentication...
        </div>
      }
    >
      <AuthClient />
    </Suspense>
  );
}
