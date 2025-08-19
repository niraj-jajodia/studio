
"use client";

import { Logo } from "@/components/logo";
import { NavMenu } from "./nav-menu";
import { Button } from "../ui/button";
import { LogOut, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";

export function Header() {
  const { user, userDetails, logout } = useAuth();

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
                 <div className="flex items-center gap-3">
                    <div className="text-right hidden sm:block">
                        <p className="font-semibold text-[11px]">{getDisplayName()}</p>
                        <p className="text-[10px] text-muted-foreground">{userDetails?.role || 'User'}</p>
                    </div>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Avatar className="h-10 w-10 cursor-pointer">
                                <AvatarImage src={userDetails?.photoURL || user.photoURL || ''} alt={getDisplayName() || 'User'} />
                                <AvatarFallback>{getFallback()}</AvatarFallback>
                            </Avatar>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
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
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={logout}>
                                <LogOut className="mr-2"/>
                                <span>Logout</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                 </div>
            )}
        </div>
      </div>
    </header>
  );
}
