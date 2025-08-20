

"use client";

import { Logo } from "@/components/logo";
import { NavMenu } from "./nav-menu";
import { Button } from "../ui/button";
import { LogOut, Settings, Sun, Moon, Laptop, Bell } from "lucide-react";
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
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";

export function Header() {
  const { user, userDetails, logout } = useAuth();
  const { setTheme } = useTheme();
  const pathname = usePathname();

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

  const isDashboard = pathname === '/' || pathname.endsWith('/dashboard');


  return (
    <header className="sticky top-0 z-40 w-full border-b bg-header-background text-primary-foreground">
      <div className="container flex h-20 items-center">
        <div className="flex-1">
          {isDashboard ? (
            <div className="flex items-center gap-4">
                <Avatar className="h-12 w-12 border-2 border-primary-foreground/50">
                    <AvatarImage src={userDetails?.photoURL || user?.photoURL || ''} alt={getDisplayName() || 'User'} />
                    <AvatarFallback>{getFallback()}</AvatarFallback>
                </Avatar>
                <div>
                    <p className="text-sm font-medium">Welcome!</p>
                    <p className="font-bold text-lg">{userDetails?.firstName || 'User'}</p>
                </div>
            </div>
          ) : (
             <Logo />
          )}
        </div>
        
        <div className="flex flex-1 items-center justify-end space-x-2 md:flex-none">
            {user && (
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                         <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                            <Settings />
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
  );
}
