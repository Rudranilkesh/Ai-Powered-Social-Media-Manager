import { useState } from 'react'
import Sidebar from './Sidebar';
import { Outlet, useLocation } from 'react-router-dom';
import { MenuIcon } from 'lucide-react';
import { dummyPostsData } from '../assets/assets';
import type { SchedulerContext, SchedulerPost } from './PostQueuePanel';

const pageTitles: Record<string,string> = {
    "/dashboard":"Dashboard",
    "/accounts":"Accounts",
    "/scheduler":"Scheduler",
    "/ai-composer":"AI Studio"
}

const Layout = () => {
    const location = useLocation();
    const title = pageTitles[location.pathname] || "SocialSync AI";

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    // Share the demo queue between AI Studio and Scheduler until the API is connected.
    const [posts, setPosts] = useState<SchedulerPost[]>(() => [...dummyPostsData]);
    const addScheduledPost = (post: SchedulerPost) => {
      setPosts((current) => [...current, post]);
    };

  return (
    <div className="flex h-dvh bg-canvas font-app text-ink">
      <a href="#main-content" className="sidebar-focus sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-surface focus:p-4">Skip to content</a>
      
      <Sidebar isOpen={isMobileMenuOpen} setIsOpen={setIsMobileMenuOpen} />

      <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
        {/* TOP BAR*/}
        <header className="min-h-18 shrink-0 bg-surface border-b border-line flex items-center px-4 py-3 md:px-8 gap-4">

            <button
                type="button"
                aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={isMobileMenuOpen}
                aria-controls="app-sidebar"
                className="sidebar-focus md:hidden flex size-11 shrink-0 items-center justify-center text-ink-muted rounded-xl hover:bg-surface-soft"
                onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
            >
                <MenuIcon aria-hidden="true" className="size-6" />
            </button>
            <div>
                <h1 className="text-2xl font-semibold">{title}</h1>
                <p className="text-sm text-ink-muted hidden sm:block">Manage and automate your social presence</p>
            </div>
          
        </header>

        <main id="main-content" tabIndex={-1} className="sidebar-focus flex-1 overflow-auto p-4 sm:p-6 md:p-8">
          <Outlet context={{ posts, addScheduledPost } satisfies SchedulerContext} />
        </main>
      </div>
    </div>
  )
}

export default Layout
