
"use client";

import { Logo } from "@/components/logo";
import { NavMenu } from "./nav-menu";
import { Button } from "../ui/button";
import { LogOut, Settings, Sun, Moon, Laptop, Bell, Trash2, Menu, RefreshCw, Calculator, Info } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuPortal
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "next-themes";
import * as React from "react";
import { useToast } from "@/hooks/use-toast";
import { resetAllData, sendExpiryNotifications } from "@/data/firebase-data";
import { cn } from "@/lib/utils";
import { NotificationsPopover } from "../notifications/notifications-popover";
import { useRouter } from "next/navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { CalculatorComponent } from "../calculator";
import { Footer } from "./footer";

export function Header() {
  const { user, userDetails, logout } = useAuth();
  const { setTheme } = useTheme();
  const { toast } = useToast();
  const router = useRouter();
  const [isResetAlertOpen, setIsResetAlertOpen] = React.useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = React.useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = React.useState(false);
  const isAdmin = userDetails?.role === 'Admin';
  const isManager = userDetails?.role === 'Manager';
  const isManagerOrAdmin = isAdmin || isManager;
  const [isSheetOpen, setIsSheetOpen] = React.useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);

  React.useEffect(() => {
    if (isManagerOrAdmin) {
        sendExpiryNotifications();
    }
  }, [isManagerOrAdmin]);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key.toUpperCase() === 'C') {
        event.preventDefault();
        setIsCalculatorOpen(o => !o);
      }
       if (event.shiftKey && event.key.toUpperCase() === 'R') {
        event.preventDefault();
        handleRefresh();
      }
       if (event.shiftKey && event.key.toUpperCase() === 'N') {
        event.preventDefault();
        setIsNotificationsOpen(o => !o);
      }
       if (event.shiftKey && event.key.toUpperCase() === 'S') {
        event.preventDefault();
        setIsSettingsOpen(o => !o);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const getDisplayName = () => {
    if (userDetails?.firstName && userDetails?.lastName) {
      return `${userDetails.firstName} ${userDetails.lastName}`;
    }
    return user?.displayName || user?.email;
  }
  
  const getFallback = () => {
    if (userDetails?.firstName) {
      return userDetails.firstName.charAt(0).toUpperCase();
    }
    return user?.displayName?.charAt(0).toUpperCase() || 'U';
  }

  const handleResetData = async () => {
    try {
        await resetAllData();
        toast({
            title: "Data Reset Successful",
            description: "All order data has been cleared.",
        });
        // Reload the page to reflect the cleared state
        window.location.reload();
    } catch (error) {
        console.error("Failed to reset data", error);
        toast({
            title: "Error",
            description: "Failed to reset order data.",
            variant: "destructive",
        });
    } finally {
        setIsResetAlertOpen(false);
    }
  };

  const handleRefresh = () => {
    window.location.reload();
  }


  return (
    <>
      <AlertDialog open={isResetAlertOpen} onOpenChange={setIsResetAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action is irreversible. All order data will be permanently deleted from the database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleResetData} className="bg-destructive hover:bg-destructive/90">
              Yes, delete all order data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isAboutModalOpen} onOpenChange={setIsAboutModalOpen}>
        <DialogContent className="sm:max-w-md text-center">
            <DialogHeader className="space-y-4">
                <div className="mx-auto">
                    <Logo />
                </div>
                <DialogTitle>© J.U. Polymers Pvt. Ltd. All Rights Reserved.</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground px-4">
                    This application and all associated data are the confidential and proprietary property of J.U. Polymers Pvt. Ltd. Unauthorized access, use, reproduction, or distribution of any part of this application or its data is strictly prohibited.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter className="pt-4">
                <div className="w-full -mb-16">
                    <Footer />
                </div>
            </DialogFooter>
        </DialogContent>
      </Dialog>


      <CalculatorComponent isOpen={isCalculatorOpen} onClose={() => setIsCalculatorOpen(false)} />

      <header className="sticky top-0 z-40 w-full border-b bg-header-background">
        <div className="container flex h-20 items-center justify-between">
          <div className="flex items-center space-x-2 md:space-x-6">
            <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
                <SheetTrigger asChild>
                    <Button variant="ghost" size="icon" className="md:hidden text-primary">
                        <Menu />
                        <span className="sr-only">Toggle Menu</span>
                    </Button>
                </SheetTrigger>
                <SheetContent side="left" className="p-0">
                     <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                    <div className="flex h-20 items-center justify-center border-b">
                        <Logo />
                    </div>
                     <div className="p-4">
                        <NavMenu orientation="vertical" onLinkClick={() => setIsSheetOpen(false)} />
                    </div>
                </SheetContent>
            </Sheet>
            <Logo />
            <NavMenu />
          </div>
          
          <div className="flex items-center space-x-2 rounded-full bg-primary/20 p-1 text-primary-foreground">
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                             <Button variant="ghost" size="icon" className="relative text-black dark:text-white" onClick={() => setIsCalculatorOpen(true)}>
                                <Calculator />
                                <span className="sr-only">Calculator</span>
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Calculator (Shift+C)</p>
                        </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="relative text-black dark:text-white" onClick={handleRefresh}>
                                <RefreshCw />
                                <span className="sr-only">Refresh Page</span>
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Refresh (Shift+R)</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
              {(isAdmin || isManager) && <NotificationsPopover isOpen={isNotificationsOpen} onOpenChange={setIsNotificationsOpen} />}
              {user && (
                  <DropdownMenu open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                      <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                              <Avatar className="h-8 w-8">
                                  <AvatarImage src={userDetails?.photoURL || user?.photoURL || ''} alt={getDisplayName() || 'User'} />
                                  <AvatarFallback>{getFallback()}</AvatarFallback>
                              </Avatar>
                          </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="text-foreground">
                          <DropdownMenuLabel>
                              <p className="font-medium">{getDisplayName()}</p>
                              <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <Link href="/settings">
                              <DropdownMenuItem>
                                  <Settings className="mr-2"/>
                                  <span>Settings</span>
                              </DropdownMenuItem>
                          </Link>
                          <DropdownMenuSub>
                              <DropdownMenuSubTrigger>
                                  <Sun className="mr-2 h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                                  <Moon className="absolute mr-2 h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                                  <span>Theme</span>
                              </DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                  <DropdownMenuSubContent>
                                      <DropdownMenuItem onClick={() => setTheme("light")}>
                                          <Sun className="mr-2 h-4 w-4" />
                                          <span>Light</span>
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => setTheme("dark")}>
                                          <Moon className="mr-2 h-4 w-4" />
                                          <span>Dark</span>
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => setTheme("system")}>
                                          <Laptop className="mr-2 h-4 w-4" />
                                          <span>System</span>
                                      </DropdownMenuItem>
                                  </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                          </DropdownMenuSub>
                           {isAdmin && (
                            <DropdownMenuItem onClick={() => setIsResetAlertOpen(true)} className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                <Trash2 className="mr-2"/>
                                <span>Reset Order Data</span>
                            </DropdownMenuItem>
                           )}
                           <DropdownMenuSeparator />
                           <DropdownMenuItem onClick={() => setIsAboutModalOpen(true)}>
                               <Info className="mr-2" />
                               <span>About</span>
                           </DropdownMenuItem>
                           <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={logout}>
                              <LogOut className="mr-2"/>
                              <span>Logout</span>
                          </DropdownMenuItem>
                      </DropdownMenuContent>
                  </DropdownMenu>
              )}
          </div>
        </div>
      </header>
    </>
  );
}
