"use client";

import { useMemo, useState } from "react";
import { PageHead } from "@/components/nucleo/ui";
import { offerDates } from "@/lib/offer-calendar";

const KINDS = {
  holiday: { label: "Feriado", tag: "bg-primary text-ink", dot: "bg-primary" },
  commercial: { label: "Data comercial", tag: "bg-accent text-ink", dot: "bg-accent" },
  season: { label: "Sazonal", tag: "border border-border-hover text-foreground", dot: "border border-zinc-400" },
} as const;
const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export default function CalendarioPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selected, setSelected] = useState<string | null>(null);
  const dates = useMemo(() => offerDates(year).filter(item => Number(item.date.slice(5, 7)) === month + 1), [year, month]);
  const firstDay = new Date(year, month, 1).getDay();
  const days = new Date(year, month +  1, 0).getDate();
  const cells = Math.ceil((firstDay + days) / 7) * 7;
  const selectedDates = dates.filter(item => item.date === selected);
  function move(delta: number) { const next = new Date(year, month + delta, 1); setYear(next.getFullYear()); setMonth(next.getMonth()); setSelected(null); }
  const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(year, month, 1));
  const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-7">
      <PageHead
        title="Calendário de ofertas"
        description="Veja datas sazonais, feriados e eventos para planejar suas ofertas."
        actions={
          <div className="flex w-full items-center gap-2 lg:w-auto">
            <button type="button" onClick={() => move(-1)} className="btn w-11 px-0" aria-label="Mês anterior">&lt;</button>
            <h2 aria-live="polite" className="min-w-0 flex-1 text-center text-white lg:w-52 lg:flex-none">{monthName}</h2>
            <button type="button" onClick={() => move(1)} className="btn w-11 px-0" aria-label="Próximo mês">&gt;</button>
          </div>
        }
      />

      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-xs uppercase text-muted">
        {Object.values(KINDS).map(kind => (
          <li key={kind.label} className="flex items-center gap-2"><span aria-hidden="true" className={`h-2.5 w-2.5 ${kind.dot}`} />{kind.label}</li>
        ))}
      </ul>

      {/* Um mês em sete colunas não cabe no celular, então ali as datas viram uma lista. */}
      <ul className="border-t border-border lg:hidden">
        {dates.length === 0 && <li className="pt-5 text-muted">Nenhuma data marcada neste mês.</li>}
        {dates.map(item => (
          <li key={item.date + item.name} className="grid grid-cols-[3.75rem_1fr] gap-3 border-b border-border py-4">
            <span className="figure text-4xl">{item.date.slice(8, 10)}</span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-white"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 ${KINDS[item.category].dot}`} />{item.name}</p>
              <p className="mt-1 text-muted">{item.idea}.</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden border-l border-t border-border lg:block">
        <div className="grid grid-cols-7">
          {WEEKDAYS.map(day => <div key={day} className="border-b border-r border-border px-3 py-2.5 text-xs uppercase text-muted">{day}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: cells }, (_, i) => {
            const day = i - firstDay + 1;
            if (day < 1 || day > days) return <div key={i} className="min-h-28 border-b border-r border-border bg-surface" />;
            const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const events = dates.filter(item => item.date === date);
            return (
              <div key={i} className="min-h-28 space-y-1.5 border-b border-r border-border p-3">
                <span className={`block text-2xl font-light leading-none tracking-tight ${date === todayDate ? "text-accent" : events.length ? "text-white" : "text-zinc-500"}`}>{day}</span>
                {events.map(item => (
                  <button key={item.name} type="button" aria-pressed={selected === date} onClick={() => setSelected(date)} className={`raw block w-full px-2 py-1.5 text-left text-xs leading-snug ${KINDS[item.category].tag}`}>{item.name}</button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {selectedDates.length > 0 && (
        <section className="hidden space-y-4 border border-accent/60 bg-surface p-5 lg:block">
          <div className="flex items-center justify-between gap-4">
            <h2 className="bracket">Ideias para {selected?.slice(8, 10)}/{selected?.slice(5, 7)}</h2>
            <button type="button" onClick={() => setSelected(null)} className="btn">Fechar</button>
          </div>
          {selectedDates.map(item => (
            <div key={item.name}>
              <h3 className="text-white">{item.name}</h3>
              <p className="mt-1 text-muted">Ideias de ofertas: {item.idea}.</p>
            </div>
          ))}
        </section>
      )}

      <p className="max-w-3xl text-xs text-muted"><span className="hidden lg:inline">Clique em uma data marcada para ver ideias de ofertas. </span>Volta às aulas é um período aproximado e pode variar por região. Datas regionais e eventos locais não estão incluídos.</p>
    </div>
  );
}
