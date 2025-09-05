

"use client";

import * as React from "react";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useAuth } from "@/context/auth-context";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Label } from "@/components/ui/label";

const accountFormSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  contactNumber: z.string().optional(),
  photoURL: z.string().optional(),
});

type AccountFormValues = z.infer<typeof accountFormSchema>;

export default function AccountSettingsPage() {
    const { user, userDetails, updateUser, uploadProfilePicture } = useAuth();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [imagePreview, setImagePreview] = React.useState<string | null>(null);
    const [imageFile, setImageFile] = React.useState<File | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const form = useForm<AccountFormValues>({
        resolver: zodResolver(accountFormSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            contactNumber: '',
            photoURL: '',
        }
    });

    React.useEffect(() => {
        if (userDetails) {
            form.reset({
                firstName: userDetails.firstName || '',
                lastName: userDetails.lastName || '',
                contactNumber: userDetails.contactNumber || '',
                photoURL: userDetails.photoURL || '',
            });
        } else if (user) {
            // Fallback for when userDetails is loading
            const nameParts = user.displayName?.split(' ') || ['',''];
            form.reset({
                firstName: nameParts[0],
                lastName: nameParts.slice(1).join(' '),
                contactNumber: '', // Ensure contactNumber is not undefined
            });
        }
    }, [userDetails, user, form]);

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };
    
    async function onSubmit(data: AccountFormValues) {
        if (!user) return;
        setIsSubmitting(true);

        try {
            let photoURL = userDetails?.photoURL;
            if (imageFile) {
                photoURL = await uploadProfilePicture(user.uid, imageFile);
            }
            
            const displayName = `${data.firstName} ${data.lastName}`.trim();

            await updateUser({
                ...data,
                displayName,
                photoURL,
            });

            toast({
                title: "Account Updated",
                description: "Your profile has been successfully updated.",
            });
        } catch (error) {
            console.error("Failed to update profile", error);
            toast({
                title: "Error",
                description: "There was a problem updating your profile.",
                variant: "destructive",
            });
        } finally {
            setIsSubmitting(false);
            setImageFile(null);
            setImagePreview(null);
        }
    }

    const currentPhoto = imagePreview || userDetails?.photoURL || user?.photoURL;
    const fallbackName = (userDetails?.firstName || user?.displayName || 'U').charAt(0);


    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title="Account Settings"
                    description="Manage your personal information."
                />
                <Card>
                    <CardHeader>
                        <CardTitle>Your Profile</CardTitle>
                        <CardDescription>Update your photo and personal details here.</CardDescription>
                    </CardHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)}>
                            <CardContent className="space-y-6">
                                <div className="flex items-center gap-4">
                                     <Avatar className="h-20 w-20">
                                        <AvatarImage src={currentPhoto || ''} alt="User avatar" />
                                        <AvatarFallback>{fallbackName}</AvatarFallback>
                                    </Avatar>
                                    <div className="grid gap-2">
                                        <Button 
                                            type="button" 
                                            variant="outline" 
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <Upload className="mr-2 h-4 w-4" />
                                            Change Photo
                                        </Button>
                                         <Input 
                                            type="file" 
                                            ref={fileInputRef} 
                                            className="hidden" 
                                            accept="image/*"
                                            onChange={handleImageChange}
                                        />
                                        <p className="text-xs text-muted-foreground">JPG, GIF or PNG. 1MB max.</p>
                                    </div>
                                </div>
                                
                                <div className="grid md:grid-cols-2 gap-4">
                                    <FormField
                                        control={form.control}
                                        name="firstName"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>First Name</FormLabel>
                                                <FormControl><Input placeholder="John" {...field} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="lastName"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Last Name</FormLabel>
                                                <FormControl><Input placeholder="Doe" {...field} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <FormField
                                    control={form.control}
                                    name="contactNumber"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Contact Number</FormLabel>
                                            <FormControl><Input placeholder="+91 98765 43210" {...field} value={field.value ?? ''} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <div className="grid gap-2">
                                    <Label>Email Address</Label>
                                    <Input value={user?.email || ''} disabled />
                                    <p className="text-xs text-muted-foreground">Your email address cannot be changed.</p>
                                </div>
                                <div className="grid gap-2">
                                    <Label>Role</Label>
                                    <Input value={userDetails?.role || ''} disabled />
                                    <p className="text-xs text-muted-foreground">Your role cannot be changed.</p>
                                </div>
                            </CardContent>
                             <div className="p-6 pt-0 flex justify-end">
                                 <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Changes
                                </Button>
                            </div>
                        </form>
                    </Form>
                </Card>
            </div>
        </MainLayout>
    );
}
