
"use client";

import { Logo } from "@/components/logo";
import { NavMenu } from "./nav-menu";
import { Button } from "../ui/button";
import { LogOut, Settings, Sun, Moon, Laptop } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

export function Header() {
  const { user, userDetails, logout } = useAuth();
  const { mode, setMode } = useTheme();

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


  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur-sm">
      <div className="container flex h-20 items-center">
        <Logo />
        <div className="hidden md:block flex-1">
          <NavMenu />
        </div>
        <div className="flex flex-1 items-center justify-end space-x-4 md:flex-none">
            {user && (
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                         <div className="flex flex-col items-center gap-0 cursor-pointer">
                            <Avatar className="h-10 w-10">
                                <AvatarImage src={userDetails?.photoURL || user.photoURL || ''} alt={getDisplayName() || 'User'} />
                                <AvatarFallback>{getFallback()}</AvatarFallback>
                            </Avatar>
                            <p className="text-[10px] font-semibold hidden sm:block">{getDisplayName()}</p>
                        </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>
                            <p className="font-medium">{getDisplayName()}</p>
                            <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>
                            <Sun className="mr-2 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                            <Moon className="absolute mr-2 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                            <span>Theme</span>
                          </DropdownMenuSubTrigger>
                          <DropdownMenuPortal>
                             <DropdownMenuSubContent>
                                <DropdownMenuRadioGroup value={mode} onValueChange={setMode}>
                                  <DropdownMenuRadioItem value="light">
                                    <Sun className="mr-2" />
                                    Light
                                  </DropdownMenuRadioItem>
                                  <DropdownMenuRadioItem value="dark">
                                    <Moon className="mr-2" />
                                    Dark
                                  </DropdownMenuRadioItem>
                                  <DropdownMenuRadioItem value="system">
                                    <Laptop className="mr-2" />
                                    System
                                  </DropdownMenuRadioItem>
                                </DropdownMenuRadioGroup>
                             </DropdownMenuSubContent>
                          </DropdownMenuPortal>
                        </DropdownMenuSub>
                         <Link href="/settings">
                            <DropdownMenuItem>
                                <Settings className="mr-2"/>
                                <span>Settings</span>
                            </DropdownMenuItem>
                        </Link>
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
