'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import CampusHeader from '@/components/CampusHeader';
import { getBlocoById } from '@/data/blocos';
import { ArrowLeft, CalendarClock, ExternalLink, Layers, Zap } from 'lucide-react';
import { scheduleNamesForRoom } from '@/data/horariosRooms';

export default function BlocoPage() {
  const params = useParams();
  const id = params.id as string;
  const bloco = id ? getBlocoById(id) : undefined;

  if (!bloco) {
    return (
      <div className="mero-enter flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center text-texto-secundario">
        <h1 className="text-2xl font-bold text-texto-principal">Bloco não encontrado</h1>
        <p>O bloco &quot;{id}&quot; não existe no sistema.</p>
        <Link href="/" className="mt-3 text-destaque font-medium hover:opacity-80 transition-opacity">
          ← Voltar ao mapa
        </Link>
      </div>
    );
  }

  const totalRooms = bloco.floors.reduce((acc, f) => acc + f.rooms.length, 0);

  return (
    <div
      className="mx-auto min-h-screen max-w-340 px-4 pb-14 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8"
      style={{ '--card-accent': bloco.color } as CSSProperties}
    >
      <CampusHeader
        title={bloco.name}
        variant="block"
        accent={bloco.color}
        eyebrow={
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-texto-principal focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-destaque">
            <ArrowLeft size={14} aria-hidden="true" /> Mapa geral
          </Link>
        }
      >
        <p className="max-w-xl text-sm leading-relaxed text-texto-secundario sm:text-base">{bloco.description}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <p className="mero-room-code gap-1.5 px-3 py-1.5">
            <strong>{bloco.floors.length}</strong> {bloco.floors.length === 1 ? 'Andar' : 'Andares'}
          </p>
          <p className="mero-room-code gap-1.5 px-3 py-1.5">
            <strong>{totalRooms}</strong> {totalRooms === 1 ? 'Sala' : 'Salas'}
          </p>
        </div>
      </CampusHeader>

      {bloco.energyDashboardId && (
        <a
          href={`https://morea-ifs.org/device-fullscreen/${bloco.energyDashboardId}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="mero-card mero-enter mb-5 items-center justify-between"
          aria-label={`Ver painel de consumo elétrico do ${bloco.name}`}
        >
          <div className="flex items-center gap-3.5">
            <div className="mero-icon-tile flex size-10 shrink-0 items-center justify-center">
              <Zap size={19} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-texto-principal">Consumo Elétrico</h3>
              <p className="text-[11px] text-texto-auxiliar mt-0.5">
                Acompanhe o painel em tempo real
              </p>
            </div>
          </div>
          <ExternalLink size={16} className="mero-card-arrow shrink-0 text-texto-secundario" aria-hidden="true" />
        </a>
      )}

      {/* Andares */}
      <div className="flex flex-col gap-6 pb-16" role="region" aria-label={`Plantas do ${bloco.name}`}>
        {bloco.floors.map((floor, index) => (
          <section
            key={floor.name}
            className="mero-surface mero-enter overflow-hidden"
            style={{ '--enter-delay': `${80 + index * 55}ms` } as CSSProperties}
            aria-labelledby={`floor-title-${index}`}
          >
            <div className="mero-map-toolbar mero-floor-toolbar bg-fundo-secundario">
              <Layers size={17} className="text-texto-secundario" aria-hidden="true" />
              <h2 id={`floor-title-${index}`} className="text-sm font-semibold">{floor.name}</h2>
            </div>

            <div className="flex flex-col items-start gap-5 p-4 sm:p-5 xl:flex-row">
              <div className="flex-1 w-full min-w-0">
                {/* Imagem da planta */}
                <div className="mero-floor-plan">
                  <Image
                    src={floor.image}
                    alt={`Visão da planta baixa esquemática do ${floor.name} localizado no ${bloco.name}`}
                    className="w-full h-auto object-cover"
                    width={800}
                    height={600}
                    priority={index === 0}
                  />
                </div>
              </div>

              <div className="w-full shrink-0 xl:w-62">
                <h3 className="mero-campus-label mb-3" id={`title-rooms-${index}`}>
                  Salas e Setores
                </h3>
                <ul className="flex flex-col gap-1.5" aria-labelledby={`title-rooms-${index}`}>
                  {floor.rooms.map((room) => {
                    const scheduleRooms = scheduleNamesForRoom(bloco.id, floor.name, room.code);
                    return (
                    <li key={`${floor.name}-${room.code}`} className="flex items-center gap-2 border-b border-borda/70 py-1.5 text-[13px] leading-relaxed last:border-b-0">
                      <span
                        className="mero-room-code shrink-0 px-2 py-1"
                        aria-hidden="true"
                      >
                        {room.code}
                      </span>
                      <span className="text-texto-secundario">
                        <span className="sr-only">Sala {room.code}: </span>
                        {room.name}
                      </span>
                      {scheduleRooms.length > 0 && (
                        <span className="ml-auto flex shrink-0">
                          {scheduleRooms.map((scheduleRoom) => (
                            <Link
                              key={scheduleRoom}
                              href={`/horarios?aba=sala&sala=${encodeURIComponent(scheduleRoom)}`}
                              aria-label={`Ver horários de ${scheduleRooms.length > 1 ? scheduleRoom : room.name}`}
                              title={`Ver horários de ${scheduleRoom}`}
                              className="flex size-8 items-center justify-center rounded-sm text-texto-secundario transition-colors hover:bg-destaque-fraco hover:text-texto-principal focus:outline-none focus-visible:ring-2 focus-visible:ring-destaque"
                            >
                              <CalendarClock size={15} aria-hidden="true" />
                            </Link>
                          ))}
                        </span>
                      )}
                    </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
