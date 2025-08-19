
"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { Logo } from '@/components/logo';

const LoginPage = () => {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace('/');
    }
  }, [user, loading, router]);

  if (loading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm text-center">
        <Logo />
        <h1 className="mt-8 font-headline text-3xl font-bold">Welcome Back</h1>
        <p className="mt-2 text-muted-foreground">Sign in to continue to your dashboard.</p>
        <Button onClick={login} className="mt-8 w-full" size="lg">
          Sign In with Google
        </Button>
      </div>
    </div>
  );
};

export default LoginPage;
