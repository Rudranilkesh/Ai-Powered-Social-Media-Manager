import { useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/react';
import { useAuthContext } from '../context/auth-context';
import { BarChart3Icon, CreditCardIcon, CalendarIcon, FileTextIcon, LayoutDashboardIcon, LogOutIcon, SparklesIcon, UserIcon, XIcon } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

const navigation = [
    { label: 'Workspace', items: [
        { name: 'Dashboard', icon: LayoutDashboardIcon, path: '/dashboard' },
        { name: 'AI Studio', icon: SparklesIcon, path: '/ai-composer' },
        { name: 'Compose Post', icon: FileTextIcon, path: '/compose' },
        { name: 'Scheduler', icon: CalendarIcon, path: '/scheduler' },
        { name: 'Post Insights', icon: BarChart3Icon, path: '/insights' },
    ] },
    { label: 'Manage', items: [
        { name: 'Accounts', icon: UserIcon, path: '/accounts' },
        { name: 'Billing preview', icon: CreditCardIcon, path: '/billing' },
    ] },
];

const Sidebar = ({ isOpen, setIsOpen }: { isOpen: boolean; setIsOpen: (value: boolean) => void }) => {
    const { user } = useUser();
    const { logout } = useAuthContext();
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [signOutError, setSignOutError] = useState('');
    const name = user?.fullName || user?.username || 'Your account';
    const email = user?.primaryEmailAddress?.emailAddress;
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);

    const handleSignOut = async () => {
        if (isSigningOut) return;
        setIsSigningOut(true);
        setSignOutError('');
        try {
            await logout();
        } catch {
            setSignOutError('Unable to sign out. Please try again.');
            setIsSigningOut(false);
        }
    };

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const desktop = window.matchMedia('(min-width: 48rem)');
        if (!isOpen || desktop.matches) {
            dialog.close();
            return;
        }
        const previousOverflow = document.body.style.overflow;
        dialog.showModal();
        closeRef.current?.focus();
        document.body.style.overflow = 'hidden';
        const onResize = () => { if (desktop.matches) setIsOpen(false); };
        desktop.addEventListener('change', onResize);
        return () => {
            desktop.removeEventListener('change', onResize);
            document.body.style.overflow = previousOverflow;
            dialog.close();
        };
    }, [isOpen, setIsOpen]);

    const content = (mobile: boolean) => (
        <>
            <div className="flex min-h-20 shrink-0 items-center gap-2 border-b border-line px-4 py-4">
                <Link to="/dashboard" onClick={() => setIsOpen(false)} className="sidebar-focus flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg" aria-label="SocialSync AI dashboard">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand">
                        <SparklesIcon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-xl font-semibold tracking-tight">SocialSync <span className="text-brand">AI</span></span>
                </Link>
                {mobile && <button ref={closeRef} type="button" onClick={() => setIsOpen(false)} aria-label="Close navigation menu" className="sidebar-focus flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-soft">
                    <XIcon className="size-5" aria-hidden="true" />
                </button>}
            </div>

            <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 py-6">
                {navigation.map((group) => <div key={group.label}>
                    <h2 className="mb-3 px-3 text-xs font-semibold uppercase tracking-widest text-ink-muted">{group.label}</h2>
                    <ul className="space-y-2">
                        {group.items.map((item) => <li key={item.path}>
                            <NavLink to={item.path} end onClick={() => setIsOpen(false)} className={({ isActive }) => `sidebar-focus relative flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-base transition-colors duration-150 motion-reduce:transition-none ${isActive ? 'bg-surface-soft font-semibold text-brand' : 'text-ink-muted hover:bg-canvas hover:text-ink'}`}>
                                {({ isActive }) => <>
                                    {isActive && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-1 rounded-full bg-brand" />}
                                    <item.icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                    <span>{item.name}</span>
                                </>}
                            </NavLink>
                        </li>)}
                    </ul>
                </div>)}
            </nav>

            <footer className="shrink-0 border-t border-line bg-canvas/50 p-4">
                <p className="mb-3 text-xs font-medium text-ink-muted">Signed in</p>
                <div className="flex items-start gap-3">
                    <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-soft text-base font-semibold text-brand">{name.trim().charAt(0).toUpperCase() || 'U'}</div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold wrap-anywhere">{name}</p>
                        {email && <p className="mt-1 text-xs text-ink-muted wrap-anywhere">{email}</p>}
                    </div>
                </div>
                {signOutError && <p role="alert" className="mt-3 text-sm text-negative">{signOutError}</p>}
                <button type="button" onClick={handleSignOut} disabled={isSigningOut} className="sidebar-focus mt-4 flex min-h-11 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-muted transition-colors duration-150 hover:bg-surface-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none">
                    <LogOutIcon className="size-4" aria-hidden="true" /> {isSigningOut ? 'Signing out...' : 'Sign out'}
                </button>
            </footer>
        </>
    );

    return <>
        <aside aria-label="Workspace sidebar" className="hidden h-full w-64 shrink-0 flex-col border-r border-line bg-surface text-ink md:flex">{content(false)}</aside>
        <dialog ref={dialogRef} id="app-sidebar" aria-label="Workspace navigation" onCancel={(event) => { event.preventDefault(); setIsOpen(false); }} onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setIsOpen(false);
        }} className="m-0 h-dvh max-h-dvh w-64 max-w-full border-0 border-r border-line bg-surface p-0 font-app text-ink shadow-xl backdrop:bg-ink/40 md:hidden">
            <div className="flex h-full flex-col">{content(true)}</div>
        </dialog>
    </>;
};

export default Sidebar;
