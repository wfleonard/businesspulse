'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { currentItem, type NavItem } from '@/lib/nav'
import { cn } from '@/lib/utils'

/**
 * A row of links with the open one marked. `menu` is a site menu in a header;
 * `tabs` is the row under a page's heading. Both wrap on narrow screens, so
 * nothing is hidden.
 */
export function SectionNav({ label, items, variant = 'tabs' }: { label: string; items: NavItem[]; variant?: 'menu' | 'tabs' }) {
  const current = currentItem(items, usePathname())
  return (
    <nav
      aria-label={label}
      className={cn('flex flex-wrap text-sm print:hidden', variant === 'menu' ? '-mx-2 gap-x-1 gap-y-1' : 'gap-x-5 border-b border-border')}
    >
      {items.map((item) => {
        const on = item === current
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'whitespace-nowrap',
              variant === 'menu'
                ? cn('rounded-md px-2 py-1', on ? 'bg-primary/10 font-medium text-primary' : 'text-text-secondary hover:bg-gray-50 hover:text-dark')
                : cn('-mb-px border-b-2 py-2', on ? 'border-primary font-medium text-primary' : 'border-transparent text-text-secondary hover:text-dark')
            )}
          >
            {item.label}
            {Boolean(item.count) && (
              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">{item.count}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
