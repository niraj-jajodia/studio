
"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// This page is no longer needed. Redirect to the homepage.
const LoginPage = () => {
  const router = useRouter();

  useEffect(() => {
    router.replace('/');
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <p>Redirecting...</p>
    </div>
  );
};

export default LoginPage;
