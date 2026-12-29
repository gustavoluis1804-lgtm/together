import { useEffect, useState } from 'react'
import { useApp, useTable } from '../contexts/AppContext'
import { Field, Modal, PhotoUpload, PlaceSearchInput, btnVariant, inputCls } from './ui'
import { moneyInput } from '../pages/TripsPage'
import type { Outing } from '../lib/types'
import { fromDateTimeLocalValue, parseMoneyToCents, toDateTimeLocalValue } from '../lib/format'

export const OUTING_STATUS_LABELS: Record<Outing['status'], string> = {
  planned: 'Planejado', active: 'Em andamento', done: 'Realizado', cancelled: 'Cancelado',
}

interface FormState {
  name: string; description: string; notes: string
  address: string; lat: number | null; lng: number | null
  startsAt: string; endsAt: string; budget: string
  coverUrl: string | null; transport: string; lodging: string
  tripId: string; status: Outing['status']
}

const emptyForm = (tripId = ''): FormState => ({
  name: '', description: '', notes: '', address: '', lat: null, lng: null,
  startsAt: '', endsAt: '', budget: '', coverUrl: null,
  transport: '', lodging: '', tripId, status: 'planned',
})

export function OutingFormModal({
  open, onClose, initial, presetTripId, onSaved,
}: {
  open: boolean
  onClose: () => void
  initial: Outing | null
  presetTripId?: string
  onSaved: () => void
}) {
  const { db, toast, partner } = useApp()
  const { rows: trips } = useTable('trips', {})
  const [form, setForm] = useState<FormState>(emptyForm())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(
      initial
        ? {
            name: initial.name, description: initial.description ?? '', notes: initial.notes ?? '',
            address: initial.address ?? '', lat: initial.lat, lng: initial.lng,
            startsAt: toDateTimeLocalValue(initial.starts_at), endsAt: toDateTimeLocalValue(initial.ends_at),
            budget: moneyInput(initial.budget_cents), coverUrl: initial.cover_url,
            transport: initial.transport ?? '', lodging: initial.lodging ?? '',
            tripId: initial.trip_id ?? '', status: initial.status,
          }
        : emptyForm(presetTripId ?? '')
    )
  }, [open, initial, presetTripId])

  const save = async () => {
    if (!form.name.trim()) { toast('Dê um nome ao passeio.', 'error'); return }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        notes: form.notes.trim() || null,
        address: form.address.trim() || null,
        lat: form.lat, lng: form.lng,
        starts_at: fromDateTimeLocalValue(form.startsAt),
        ends_at: fromDateTimeLocalValue(form.endsAt),
        budget_cents: parseMoneyToCents(form.budget),
        cover_url: form.coverUrl,
        transport: form.transport.trim() || null,
        lodging: form.lodging.trim() || null,
        trip_id: form.tripId || null,
        status: form.status,
      }
      if (initial) {
        await db.update('outings', initial.id, payload)
        toast('Passeio atualizado.')
      } else {
        await db.insert('outings', payload)
        toast('Passeio criado.')
        if (partner) await db.notifyPartner('outing', 'Novo passeio criado', `“${form.name.trim()}” foi adicionado.`, '/passeios')
      }
      onSaved()
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Editar passeio' : 'Novo passeio'} wide>
      <div className="space-y-4">
        <PhotoUpload value={form.coverUrl} onChange={(u) => setForm({ ...form, coverUrl: u })} label="Foto do passeio" />
        <Field label="Nome do passeio">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Passeio pelo Lago Negro" className={inputCls} autoFocus />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vincular a uma viagem (opcional)">
            <select value={form.tripId} onChange={(e) => setForm({ ...form, tripId: e.target.value })} className={inputCls}>
              <option value="">Passeio independente</option>
              {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Outing['status'] })} className={inputCls}>
              {(Object.keys(OUTING_STATUS_LABELS) as Outing['status'][]).map((s) => (
                <option key={s} value={s}>{OUTING_STATUS_LABELS[s]}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Endereço">
          <PlaceSearchInput
            value={form.address}
            onChange={(v) => setForm({ ...form, address: v })}
            onSelect={(p) => setForm((f) => ({ ...f, address: p.address, lat: p.lat, lng: p.lng }))}
            placeholder="Buscar endereço ou lugar…"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Data e hora de início">
            <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Término">
            <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className={inputCls} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Orçamento previsto (R$)">
            <input inputMode="decimal" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="0,00" className={inputCls} />
          </Field>
          <Field label="Transporte">
            <input value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })} placeholder="Ex.: Carro próprio, Uber, trem…" className={inputCls} />
          </Field>
        </div>

        <Field label="Hospedagem">
          <input value={form.lodging} onChange={(e) => setForm({ ...form, lodging: e.target.value })} placeholder="Onde vocês vão ficar?" className={inputCls} />
        </Field>

        <Field label="Descrição">
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="O que vai rolar neste passeio?" className={inputCls} />
        </Field>

        <Field label="Observações">
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder="Reservas, códigos, lembretes…" className={inputCls} />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className={btnVariant('ghost')}>Cancelar</button>
          <button onClick={() => void save()} disabled={saving} className={btnVariant('primary')}>
            {saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Criar passeio'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
