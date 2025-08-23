
"use client";

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { Logo } from '@/components/logo';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const LoginPage = () => {
  const { user, loading, login, signup } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSignUp, setIsSignUp] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '', firstName: '', lastName: '' },
  });

  React.useEffect(() => {
    if (!loading && user) {
      router.replace('/');
    }
  }, [user, loading, router]);

  const handleSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
        if (isSignUp) {
            if (!data.firstName || !data.lastName) {
                toast({ title: "Missing Fields", description: "Please enter your first and last name.", variant: "destructive" });
                setIsSubmitting(false);
                return;
            }
            await signup(data.email, data.password, data.firstName, data.lastName);
        } else {
            await login(data.email, data.password);
        }
        // Redirect is handled by the auth context effect
    } catch (error: any) {
        console.error(`${isSignUp ? 'Signup' : 'Login'} failed`, error);
        toast({
            title: `Error during ${isSignUp ? 'signup' : 'login'}`,
            description: error.message || 'An unexpected error occurred.',
            variant: 'destructive',
        });
    } finally {
        setIsSubmitting(false);
    }
  };


  if (loading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
        <div className="flex flex-col items-center justify-center gap-6 bg-primary p-12 text-primary-foreground">
            <Logo />
            <h1 className="text-3xl font-bold">{isSignUp ? "Sign Up" : "Sign In"}</h1>
        </div>
        <div className="flex-1 rounded-t-3xl bg-card p-8 -mt-6">
            <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
                    {isSignUp && (
                        <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="firstName" render={({ field }) => (
                                <FormItem><FormLabel>First Name</FormLabel><FormControl><Input placeholder="John" {...field} className="border-0 border-b-2 rounded-none px-1 focus-visible:ring-0 focus-visible:ring-offset-0" /></FormControl><FormMessage /></FormItem>
                            )} />
                             <FormField control={form.control} name="lastName" render={({ field }) => (
                                <FormItem><FormLabel>Last Name</FormLabel><FormControl><Input placeholder="Doe" {...field} className="border-0 border-b-2 rounded-none px-1 focus-visible:ring-0 focus-visible:ring-offset-0" /></FormControl><FormMessage /></FormItem>
                            )} />
                        </div>
                    )}
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl><Input placeholder="you@example.com" {...field} className="border-0 border-b-2 rounded-none px-1 focus-visible:ring-0 focus-visible:ring-offset-0" /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl><Input type="password" placeholder="••••••••" {...field} className="border-0 border-b-2 rounded-none px-1 focus-visible:ring-0 focus-visible:ring-offset-0" /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <div className="pt-4 flex flex-col items-center gap-4">
                        <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 rounded-full" disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSignUp ? "Create Account" : "Sign In"}
                        </Button>
                        <Button variant="link" size="sm" className="text-accent" type="button" onClick={() => setIsSignUp(!isSignUp)}>
                            {isSignUp ? "Already have an account? Sign In" : "Don't have an account? Sign Up"}
                        </Button>
                    </div>
                </form>
            </Form>
        </div>
    </div>
  );
};

export default LoginPage;
