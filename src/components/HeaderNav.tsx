"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FilePlus2, History, BarChart3, Ban } from 'lucide-react';

export default function HeaderNav() {
  const pathname = usePathname();

  const navItems = [
    { href: '/', label: 'สร้างรายงาน', icon: FilePlus2 },
    { href: '/summary', label: 'สรุปผลงาน', icon: BarChart3 },
    { href: '/history', label: 'ประวัติ', icon: History },
    { href: '/cancel', label: 'ยกเลิกรายงาน', icon: Ban },
  ];

  return (
    <nav className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm font-semibold overflow-x-auto max-w-full py-0.5">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href;
        const isCancelItem = item.href === '/cancel';

        let btnStyle = 'text-blue-100 hover:bg-blue-600/60 hover:text-white';
        if (isActive && isCancelItem) {
          btnStyle = 'bg-red-600 text-white shadow-sm ring-1 ring-red-400';
        } else if (isActive) {
          btnStyle = 'bg-white text-blue-700 shadow-sm';
        } else if (isCancelItem) {
          btnStyle = 'bg-red-500/20 text-red-50 border border-red-300/40 hover:bg-red-600 hover:text-white hover:border-red-500';
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap ${btnStyle}`}
          >
            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
