'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { blocos } from '@/data/blocos';
import ThemeSwitcher from './ThemeSwitcher';
import { CalendarClock, GraduationCap, Map, MapPin } from 'lucide-react';

export default function SideBar() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      menuButton.current?.focus();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  const toggleSidebar = () => setIsOpen(!isOpen);
  const closeSidebar = () => setIsOpen(false);

  const isActive = (path: string) => pathname === path;

  return (
    <>
      <div className="sticky top-0 z-5000 flex h-16 items-center gap-3 border-b border-borda bg-fundo-secundario px-4 lg:hidden">
        <button
          ref={menuButton}
          type="button"
          className="flex size-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.25 rounded-md border border-borda bg-fundo-principal focus-visible:outline-2 focus-visible:outline-destaque"
          onClick={toggleSidebar}
          aria-label={isOpen ? 'Fechar Menu' : 'Abrir Menu Principal'}
          aria-expanded={isOpen}
          aria-controls="menu-lateral"
        >
          <span className={`block h-0.5 w-5 rounded-xs bg-texto-principal transition-transform ${isOpen ? 'rotate-45 translate-y-1.75' : ''}`} aria-hidden="true" />
          <span className={`block h-0.5 w-5 rounded-xs bg-texto-principal transition-opacity ${isOpen ? 'opacity-0' : ''}`} aria-hidden="true" />
          <span className={`block h-0.5 w-5 rounded-xs bg-texto-principal transition-transform ${isOpen ? '-rotate-45 -translate-y-1.75' : ''}`} aria-hidden="true" />
        </button>
        <Link href="/" onClick={closeSidebar} className="flex min-h-11 items-center font-mono text-lg font-black tracking-tight text-texto-principal focus-visible:outline-2 focus-visible:outline-destaque">
          MERO
        </Link>
      </div>

      {isOpen && (
        <div
          data-testid="mobile-sidebar-backdrop"
          className="fixed inset-x-0 top-16 bottom-0 z-3000 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        id="menu-lateral"
        role="navigation"
        aria-label="Navegação Principal do Campus"
        className={`fixed top-16 left-0 z-4000 flex h-[calc(100dvh-4rem)] w-65 max-w-[85vw] flex-col overflow-hidden border-r border-borda bg-fundo-secundario/95 backdrop-blur-xl transition-transform duration-300 ease-in-out lg:visible lg:top-0 lg:h-dvh lg:translate-x-0 ${isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className="hidden min-h-19 items-center border-b border-borda px-5 pt-6 pb-4 lg:flex">
          <div className="flex items-center gap-2.5">
            <span className="mero-icon-tile grid size-9 place-items-center" aria-hidden="true"><Map size={18} /></span>
            <span className="font-mono text-xl font-black tracking-tight text-texto-principal">MERO</span>
          </div>
        </div>

        {/* Navegação */}
        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 flex flex-col gap-0.5" aria-label="Navegação de Setores e Blocos">
          <Link
            href="/"
            onClick={closeSidebar}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-150 relative ${
              isActive('/') 
                ? 'bg-destaque-fraco text-destaque' 
                : 'text-texto-secundario hover:bg-white/5 hover:text-texto-principal'
            }`}
            aria-current={isActive('/') ? 'page' : undefined}
          >
            {isActive('/') && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.75 h-5 bg-destaque rounded-r-sm" aria-hidden="true" />}
            <span className="w-5 flex justify-center" aria-hidden="true"><MapPin size={18} /></span>
            <span>Mapa Geral</span>
          </Link>

          <Link
            href="/horarios"
            onClick={closeSidebar}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-150 relative ${
              isActive('/horarios')
                ? 'bg-destaque-fraco text-destaque'
                : 'text-texto-secundario hover:bg-white/5 hover:text-texto-principal'
            }`}
            aria-current={isActive('/horarios') ? 'page' : undefined}
          >
            {isActive('/horarios') && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.75 h-5 bg-destaque rounded-r-sm" aria-hidden="true" />}
            <span className="w-5 flex justify-center" aria-hidden="true"><CalendarClock size={18} /></span>
            <span>Horários</span>
          </Link>

          <Link
            href="/minha-grade"
            onClick={closeSidebar}
            className={`relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${isActive('/minha-grade') ? 'bg-destaque-fraco text-destaque' : 'text-texto-secundario hover:bg-white/5 hover:text-texto-principal'}`}
            aria-current={isActive('/minha-grade') ? 'page' : undefined}
          >
            {isActive('/minha-grade') && <span className="absolute left-0 top-1/2 h-5 w-0.75 -translate-y-1/2 rounded-r-sm bg-destaque" aria-hidden="true" />}
            <span className="flex w-5 shrink-0 justify-center" aria-hidden="true"><GraduationCap size={18} /></span>
            <span>Minha grade</span>
          </Link>

          <div className="px-3 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-texto-auxiliar" aria-hidden="true">
            <span>Blocos</span>
          </div>

          {blocos.map((bloco) => (
            <Link
              key={bloco.id}
              href={`/bloco/${bloco.id}`}
              onClick={closeSidebar}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-150 relative ${
                isActive(`/bloco/${bloco.id}`) 
                  ? 'bg-destaque-fraco text-destaque' 
                  : 'text-texto-secundario hover:bg-white/5 hover:text-texto-principal'
              }`}
              aria-current={isActive(`/bloco/${bloco.id}`) ? 'page' : undefined}
            >
              {isActive(`/bloco/${bloco.id}`) && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.75 h-5 bg-destaque rounded-r-sm" />}
              <span
                className="size-2 shrink-0 ml-1.5 shadow-[2px_2px_0_var(--fundo-principal)]"
                style={{ backgroundColor: bloco.color || 'var(--color-destaque)' }}
              />
              <span>{bloco.name}</span>
            </Link>
          ))}
        </nav>

        {/* Switcher de Tema */}
        <div className="p-4 border-t border-borda flex flex-col gap-3">
          <ThemeSwitcher />
          <div className="text-center">
            <span className="text-[11px] tracking-wide text-texto-auxiliar">Projeto Morea · IFS</span>
          </div>
        </div>
      </aside>
    </>
  );
}
