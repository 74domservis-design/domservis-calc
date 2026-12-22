'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Settings, Plus, Minus, Trash2, Copy, Save, X, RefreshCw, Check, Phone, Info, ChevronDown, Blinds, Truck, Ruler, PackageCheck } from 'lucide-react'

type Material = { id: string; name: string; price: number; image?: string; note?: string }
type Item = { id: string; kind: 'Горизонтальные' | 'Вертикальные'; width: number; height: number; material: Material; qty: number; install: string; arch: boolean; archDepth?: string; colorNote?: string; mountType: string; unitCost: number; installCost?: number; privateClient?: boolean; materialCost?: number }
type Guide = { text: string; image?: string }
const formatArchDetails = (item: Pick<Item, 'archDepth' | 'colorNote'>) => {
  const depth = item.archDepth ? ` (вырез ${item.archDepth} см)` : ''
  const colors = item.colorNote ? `${depth ? ', ' : '; '}цвета: ${item.colorNote}` : ''
  return `Форма: арка${depth}${colors}`
}
type PriceData = { horizontal: Material[]; vertical: Material[]; mountPvh: number; mountWall: number; horBase: number; horAdd: number; horToilet: number; verBase: number; verAdd: number; postRate: number; zamerGomelObl: number; guideH?: Guide; guideV?: Guide }
type ZamerDraft = { needed: boolean; zone: 'city' | 'obl' | null; address: string; cost: number }
type Contact = { id: string; name: string; extra: string }
type ArchiveEntry = { id: string; date: string; customer: string; phone?: string; delivery?: 'city' | 'post'; places?: number; postRate?: number; total: number; items: Item[]; text: string; installPrivate?: boolean; installManual?: number | null; zamerNeeded?: boolean; zamerZone?: 'city' | 'obl' | null; zamerAddress?: string; zamerCost?: number }
type SheetRow = Record<string, string>
const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTmDAiAspp-BUYxAz_1tw1qft5k4kXkksP8ILpj2S7ISxiWwgkRSNvWZUHuUqE6WkbB_D5WZboxq2rP/pub?gid=0&single=true&output=csv'
const DEFAULTS: PriceData = {
  horizontal: [{ id: 'h-white', name: 'Белый', price: 52 }, { id: 'h-metal', name: 'Серебро / Золото металлик', price: 56 }, { id: 'h-color', name: 'Цветной гладкий', price: 60 }],
  vertical: [{ id: 'v-line', name: 'Ткань Лайн', price: 26.9 }, { id: 'v-niagara', name: 'Ткань Ниагара', price: 28 }, { id: 'v-sandra', name: 'Ткань Сандра', price: 32 }, { id: 'v-ariel', name: 'Ткань Ариель', price: 36 }, { id: 'v-tiffany', name: 'Ткань Тиффани, Лён, Блюз', price: 45 }, { id: 'v-other', name: 'Другие ткани / БлэкАут / Пластик', price: 0, note: 'Расчет по запросу менеджера' }],
  mountPvh: 15, mountWall: 18, horBase: 26, horAdd: 10, horToilet: 42, verBase: 36, verAdd: 12, postRate: 20, zamerGomelObl: 20,
  guideH: { text: 'Измерьте ширину и высоту стекла. Для установки на створку добавьте по 2–3 см к ширине. Проверьте, чтобы изделие не мешало ручке окна.' },
  guideV: { text: 'Измерьте ширину карниза и высоту от места крепления до подоконника или пола. Оставьте 1–2 см зазора снизу. Для широких проёмов карниз делится на секции.' },
}
const rub = (n: number) => `${n.toFixed(2).replace('.', ',')} руб.`
const fmt2 = (n: number) => n.toFixed(2).replace('.', ',')
const fmtShort = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace('.', ',')
const roundUnitByKind = (kind: Item['kind'], value: number) => kind === 'Вертикальные' ? Math.ceil(Math.round(value * 100) / 100) : Math.round(value * 10) / 10
const itemCostByKind = (kind: Item['kind'], unit: number, qty: number) => { const roundedUnit = roundUnitByKind(kind, unit); return kind === 'Вертикальные' ? roundedUnit * qty : Math.round(roundedUnit * qty * 10) / 10 }
const rubByKind = (kind: Item['kind'], value: number) => kind === 'Вертикальные' ? `${Math.round(value)} руб.` : rub(value)
const rubAmount = (value: number) => Number.isInteger(value) ? `${value} руб.` : rub(value)
const INSTALL_NONE = 'Без монтажа'
const INSTALL_PVH = 'На окно ПВХ'
const INSTALL_COMPLEX = 'Сложный монтаж'
const INSTALL_VERTICAL = 'Установка'
const normalizeInstall = (item: Pick<Item, 'kind' | 'install'>) => {
  if (!item.install || item.install === INSTALL_NONE) return INSTALL_NONE
  if (item.kind === 'Вертикальные') return INSTALL_VERTICAL
  return item.install === INSTALL_PVH || item.install === 'На ПВХ окно' ? INSTALL_PVH : INSTALL_COMPLEX
}
const activeRow = (row: SheetRow) => ['да', 'yes', 'true', '1'].includes((row.active || '').toLowerCase())
const DEFAULT_CONTACTS: Contact[] = [
  { id: 'phone_office', name: 'Офис: +375 (29) 156-00-58', extra: '375291560058' },
  { id: 'phone_manager', name: 'Менеджер: +375 (44) 784-80-39', extra: '375447848039' },
  { id: 'phone_warehouse', name: 'Склад (наличие): +375 (29) 660-51-19', extra: '375296605119' },
]
const contactsFromRows = (rows: SheetRow[]): Contact[] => rows.filter(row => row.id?.startsWith('phone_') && activeRow(row)).map(row => ({ id: row.id, name: row.name || '', extra: (row.extra || '').replace(/\D/g, '') })).filter(contact => contact.name && contact.extra)
const archiveDate = (value: string) => value.replace(/(\d{2}:\d{2}):\d{2}/, '$1')
const archivePhone = (value?: string) => {
  if (!value) return ''
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('375') && digits.length === 12) digits = digits.slice(3)
  else if (digits.startsWith('80') && digits.length === 11) digits = digits.slice(2)
  return digits.length === 9 ? `${digits.slice(0, 2)} ${digits.slice(2, 5)}-${digits.slice(5, 7)}-${digits.slice(7)}` : value.trim()
}
const archiveQuantitySummary = (orderItems: Item[]) => {
  const count = orderItems.reduce((sum, item) => sum + item.qty, 0)
  const vertical = orderItems.filter(item => item.kind === 'Вертикальные').reduce((sum, item) => sum + item.qty, 0)
  const horizontal = orderItems.filter(item => item.kind === 'Горизонтальные').reduce((sum, item) => sum + item.qty, 0)
  const types = [vertical ? `верт. - ${vertical}` : '', horizontal ? `гориз. - ${horizontal}` : ''].filter(Boolean).join(', ')
  return `${count} шт. (${types})`
}
const safeParse = <T,>(key: string, fallback: T): T => { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback } catch { return fallback } }
function parseCsv(text: string) {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === '"' && text[i + 1] === '"' && quoted) { cell += '"'; i++ } else if (c === '"') quoted = !quoted; else if (c === ',' && !quoted) { row.push(cell); cell = '' } else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' } else cell += c }
  if (cell || row.length) { row.push(cell); rows.push(row) } return rows
}
function pricesFromRows(active: SheetRow[], current: PriceData): PriceData {
  const next: PriceData = { ...current, horizontal: active.filter(x => x.type === 'horizontal').map(x => ({ id: x.id, name: x.name, price: Number(String(x.value).replace(',', '.')) || 0, image: x.image_url, note: x.extra })), vertical: active.filter(x => x.type === 'vertical').map(x => ({ id: x.id, name: x.name, price: Number(String(x.value).replace(',', '.')) || 0, image: x.image_url, note: x.extra })), guideH: active.find(x => x.id === 'guide_h') ? { text: active.find(x => x.id === 'guide_h')!.extra, image: active.find(x => x.id === 'guide_h')!.image_url } : current.guideH, guideV: active.find(x => x.id === 'guide_v') ? { text: active.find(x => x.id === 'guide_v')!.extra, image: active.find(x => x.id === 'guide_v')!.image_url } : current.guideV }
  for (const r of active.filter(x => x.type === 'setting')) {
    const value = Number(String(r.value).replace(',', '.'))
    if (Number.isNaN(value)) continue
    if (r.id === 'mount_pvh') next.mountPvh = value
    if (r.id === 'mount_wall') next.mountWall = value
    if (r.id === 'post_rate') next.postRate = value
    if (r.id === 'zamer_gomel_obl') next.zamerGomelObl = value
    if (r.id === 'montazh_hor_base') next.horBase = value
    if (r.id === 'montazh_hor_add') next.horAdd = value
    if (r.id === 'montazh_hor_toilet') next.horToilet = value
    if (r.id === 'montazh_ver_base') next.verBase = value
    if (r.id === 'montazh_ver_add') next.verAdd = value
  }
  if (!next.horizontal.length) next.horizontal = current.horizontal
  if (!next.vertical.length) next.vertical = current.vertical
  return next
}
async function getPublishedSettings() {
  const response = await fetch(CSV_URL, { cache: 'no-store' })
  if (!response.ok) throw new Error('Unable to load published spreadsheet')
  const rows = parseCsv(await response.text())
  const headers = rows.shift()?.map(value => value.trim().toLowerCase()) || []
  const records: SheetRow[] = rows.map(row => Object.fromEntries(headers.map((header, index) => [header, (row[index] || '').trim()])))
  const active = records.filter(activeRow)
  const sheetPin = active.find(row => row.id === 'pin_code')?.value
  return { pinCode: sheetPin && /^\d{4}$/.test(sheetPin) ? sheetPin : null, contacts: contactsFromRows(active), prices: pricesFromRows(active, DEFAULTS) }
}

export default function BlindsCalculator() {
  const [delivery, setDelivery] = useState<'city' | 'post'>('city'); const skipAutoPlaces = useRef(false)
  const [kind, setKind] = useState<'Горизонтальные' | 'Вертикальные'>('Горизонтальные')
  const [width, setWidth] = useState(''); const [height, setHeight] = useState(''); const [qty, setQty] = useState(1)
  const [selected, setSelected] = useState('h-white'); const [install, setInstall] = useState(INSTALL_NONE); const [arch, setArch] = useState(false); const [archDepth, setArchDepth] = useState(''); const [colorNote, setColorNote] = useState(''); const [mountType, setMountType] = useState('Потолок')
  const [installPrivate, setInstallPrivate] = useState(false); const [installManual, setInstallManual] = useState<number | null>(null)
  const [items, setItems] = useState<Item[]>([]); const [customer, setCustomer] = useState(''); const [phone, setPhone] = useState('')
  const [places, setPlaces] = useState(1); const [postRate, setPostRate] = useState(DEFAULTS.postRate); const [prices, setPrices] = useState<PriceData>(DEFAULTS); const [contacts, setContacts] = useState<Contact[]>(DEFAULT_CONTACTS)
  const [modal, setModal] = useState<'archive' | 'settings' | 'pin' | 'copy' | null>(null); const [pin, setPin] = useState(''); const [pinCode, setPinCode] = useState('3272'); const [pinError, setPinError] = useState(''); const [draft, setDraft] = useState(''); const [archive, setArchive] = useState<ArchiveEntry[]>([])
  const [notice, setNotice] = useState(''); const [loaded, setLoaded] = useState(false); const [syncing, setSyncing] = useState(false)
  const [zamerOpen, setZamerOpen] = useState(false); const [zamerNeeded, setZamerNeeded] = useState(false); const [zamerZone, setZamerZone] = useState<'city' | 'obl' | null>(null); const [zamerAddress, setZamerAddress] = useState(''); const [zamerCost, setZamerCost] = useState(0); const prevZamerAddress = useRef('')
  useEffect(() => { void getPublishedSettings().then(({ pinCode: code, contacts: sheetContacts, prices: sheetPrices }) => { if (code) setPinCode(code); setContacts(sheetContacts); setPrices(sheetPrices); setPostRate(sheetPrices.postRate); localStorage.setItem('blinds-prices', JSON.stringify(sheetPrices)) }).catch(() => undefined); const stored = safeParse<Partial<PriceData>>('blinds-prices', DEFAULTS); const p: PriceData = stored.horBase === undefined ? { ...DEFAULTS } : { ...DEFAULTS, ...stored, zamerGomelObl: stored.zamerGomelObl ?? DEFAULTS.zamerGomelObl }; setPrices(p); setPostRate(p.postRate ?? 15); setItems(safeParse<Item[]>('blinds-draft-items', [])); setCustomer(localStorage.getItem('blinds-customer') || ''); setPhone(localStorage.getItem('blinds-phone') || ''); setArchive(safeParse('blinds-archive', [])); const z = safeParse<ZamerDraft>('blinds-zamer', { needed: false, zone: null, address: '', cost: 0 }); setZamerNeeded(Boolean(z.needed)); setZamerZone(z.zone === 'city' || z.zone === 'obl' ? z.zone : null); setZamerAddress(typeof z.address === 'string' ? z.address : ''); setZamerCost(Math.max(0, Number(z.cost) || 0)); prevZamerAddress.current = typeof z.address === 'string' ? z.address : ''; const inst = safeParse<{ private?: boolean; manual?: number | null } | null>('blinds-install', null); setInstallPrivate(Boolean(inst?.private)); setInstallManual(typeof inst?.manual === 'number' ? Math.max(0, inst.manual) : null); setLoaded(true); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined) }, [])
  useEffect(() => { if (!loaded) return; localStorage.setItem('blinds-draft-items', JSON.stringify(items)); localStorage.setItem('blinds-customer', customer); localStorage.setItem('blinds-phone', phone) }, [items, customer, phone, loaded])
  useEffect(() => { if (!loaded) return; localStorage.setItem('blinds-zamer', JSON.stringify({ needed: zamerNeeded, zone: zamerZone, address: zamerAddress, cost: zamerCost })) }, [zamerNeeded, zamerZone, zamerAddress, zamerCost, loaded])
  useEffect(() => { if (!loaded) return; localStorage.setItem('blinds-install', JSON.stringify({ private: installPrivate, manual: installManual })) }, [installPrivate, installManual, loaded])
  useEffect(() => {
    const prev = prevZamerAddress.current
    const next = zamerAddress.trim()
    if (prev === next) return
    prevZamerAddress.current = next
    setCustomer(current => {
      let base = current
      if (prev) {
        if (base === prev) base = ''
        else if (base.endsWith(`, ${prev}`)) base = base.slice(0, -(prev.length + 2))
        else if (base.startsWith(`${prev}, `)) base = base.slice(prev.length + 2)
        else if (base.endsWith(` - ${prev}`)) base = base.slice(0, -(prev.length + 3))
        else if (base.startsWith(`${prev} - `)) base = base.slice(prev.length + 3)
      }
      if (!next) return base
      return base ? `${base}, ${next}` : next
    })
  }, [zamerAddress])
  useEffect(() => { if (kind === 'Вертикальные' && !prices.vertical.some(x => x.id === selected)) setSelected(prices.vertical[0]?.id || ''); if (kind === 'Горизонтальные' && !prices.horizontal.some(x => x.id === selected)) setSelected(prices.horizontal[0]?.id || '') }, [kind, prices, selected])
  useEffect(() => { const options = kind === 'Горизонтальные' ? [INSTALL_NONE, INSTALL_PVH, INSTALL_COMPLEX] : [INSTALL_NONE, INSTALL_VERTICAL]; if (!options.includes(install)) setInstall(INSTALL_NONE) }, [kind, install])
  const materials = kind === 'Горизонтальные' ? prices.horizontal : prices.vertical
  const material = materials.find(x => x.id === selected) || materials[0]
  const w = Math.max(0, Number(width) || 0), h = Math.max(0, Number(height) || 0)
  const calcHeight = kind === 'Вертикальные' ? Math.max(h, 150) : h
  const area = Math.max(kind === 'Горизонтальные' ? 0.8 : 1, w * calcHeight / 10000)
  const materialUnit = material ? area * material.price : 0
  const currentCost = material && material.price > 0 ? itemCostByKind(kind, materialUnit, qty) : 0
  const formula = !material || material.price === 0 ? '' : `${fmt2(materialUnit)} × ${qty}`
  const pricedItems = useMemo(() => items.map(item => { const installLabel = normalizeInstall(item); const unitMaterial = item.materialCost ?? Math.max(0, item.unitCost - (item.installCost ?? 0)); const roundedUnit = roundUnitByKind(item.kind, unitMaterial); return { ...item, installLabel, materialUnit: unitMaterial, roundedUnit, total: itemCostByKind(item.kind, unitMaterial, item.qty) } }), [items])
  const installAuto = useMemo(() => {
    const count = (predicate: (item: Item) => boolean) => items.reduce((sum, item) => sum + (predicate(item) ? item.qty : 0), 0)
    const pvh = count(item => item.kind === 'Горизонтальные' && normalizeInstall(item) === INSTALL_PVH)
    const complex = count(item => item.kind === 'Горизонтальные' && normalizeInstall(item) === INSTALL_COMPLEX)
    const vertical = count(item => item.kind === 'Вертикальные' && normalizeInstall(item) === INSTALL_VERTICAL)
    const terms: string[] = []
    let sum = 0
    const addTerm = (value: number, text: string) => { sum += value; terms.push(text) }
    if (complex > 0) addTerm(complex * prices.horToilet, complex === 1 ? fmtShort(prices.horToilet) : `(${fmtShort(prices.horToilet)} × ${complex})`)
    if (installPrivate) {
      if (pvh > 0) addTerm(prices.horBase + (pvh - 1) * prices.horAdd, pvh === 1 ? fmtShort(prices.horBase) : `(${fmtShort(prices.horBase)} + ${fmtShort(prices.horAdd)}${pvh > 2 ? ` × ${pvh - 1}` : ''})`)
      if (vertical > 0) addTerm(prices.verBase + (vertical - 1) * prices.verAdd, vertical === 1 ? fmtShort(prices.verBase) : `(${fmtShort(prices.verBase)} + ${fmtShort(prices.verAdd)}${vertical > 2 ? ` × ${vertical - 1}` : ''})`)
    } else {
      if (pvh > 0) addTerm(pvh * prices.mountPvh, pvh === 1 ? fmtShort(prices.mountPvh) : `(${fmtShort(prices.mountPvh)} × ${pvh})`)
      if (vertical > 0) addTerm(vertical * prices.mountWall, vertical === 1 ? fmtShort(prices.mountWall) : `(${fmtShort(prices.mountWall)} × ${vertical})`)
    }
    return { sum, formula: terms.join(' + ') }
  }, [items, installPrivate, prices])
  const installSum = installManual ?? installAuto.sum
  const installTotal = delivery === 'post' ? 0 : installSum
  const postPlacesAuto = useMemo(() => { const hasH = items.some(x => x.kind === 'Горизонтальные'); const hasV = items.some(x => x.kind === 'Вертикальные'); return hasH && hasV ? 3 : hasV ? 2 : 1 }, [items])
  useEffect(() => { if (skipAutoPlaces.current) { skipAutoPlaces.current = false; return } if (delivery === 'post') setPlaces(postPlacesAuto) }, [postPlacesAuto, delivery])
  const preRound = pricedItems.reduce((sum, item) => sum + item.total, 0) + (delivery === 'post' ? places * postRate : 0) + (zamerNeeded ? zamerCost : 0) + installTotal
  const total = Math.round(preRound)
  const formatTotal = (n: number) => `${Math.round(n)} руб.`
  function composeText(orderItems = pricedItems, finalTotal = total) {
    const zamerPaid = zamerNeeded && zamerCost > 0
    const zamerLine = zamerPaid ? `Выезд на замер: ${rubAmount(zamerCost)}` : ''
    const lines = orderItems.map((x, i) => {
      const title = `${i + 1}. ${x.kind} — ${x.width} × ${x.height} см, ${x.material.name}${x.arch ? `; ${x.archDepth || x.colorNote ? formatArchDetails(x) : 'Арка / волна / чередование цветов'}` : x.colorNote ? `; цвета: ${x.colorNote}` : ''}`
      const details = `${x.qty} шт.${delivery === 'post' && x.kind === 'Вертикальные' ? `; крепление: ${x.mountType}` : ''}`
      return [title, details, `Итого: ${rubByKind(x.kind, x.total)}`].join('\n')
    }).join('\n')
    const deliveryLine = delivery === 'post' ? `Упаковка и почта: ${places} мест × ${rub(postRate)} = ${rub(places * postRate)}` : zamerPaid ? '' : 'Замер и доставка по городу — Бесплатно'
    const installLine = installTotal > 0 ? `Монтаж: ${rub(installTotal)}` : ''
    return [`Расчет жалюзи${customer ? ` для ${customer}` : ''}`, phone ? `Телефон: ${phone}` : '', lines, deliveryLine, zamerLine, installLine, `Всего за заказ: ${formatTotal(finalTotal)}`, 'ЧПУП «Домсервис», г. Речица', 'Тел.: +375 (29) 156-00-58, +375 (29) 101-09-09'].filter(Boolean).join('\n').replace(/\\n/g, '\n').replace(/\n{2,}/g, '\n')
  }
  function addItem() { if (!w || !h || !material) { setNotice('Укажите ширину, высоту и материал'); return } if (material.price === 0) { setNotice('Стоимость материала уточнит менеджер'); return } const itemInstall = delivery === 'post' ? INSTALL_NONE : install; const item: Item = { id: crypto.randomUUID(), kind, width: w, height: h, material, qty, install: itemInstall, arch: kind === 'Вертикальные' && arch, archDepth: kind === 'Вертикальные' && arch ? archDepth.trim() : '', colorNote: kind === 'Вертикальные' ? colorNote.trim() : '', mountType, materialCost: materialUnit, unitCost: materialUnit, installCost: 0 }; setItems(prev => [...prev, item]); setInstallManual(null); setWidth(''); setHeight(''); setQty(1); setNotice('Изделие добавлено в заказ'); setTimeout(() => setNotice(''), 2400) }
  function newOrder() { if (items.length && !window.confirm('Очистить изделия и данные клиента?')) return; setItems([]); setCustomer(''); setPhone(''); setWidth(''); setHeight(''); setInstallPrivate(false); setInstallManual(null); resetZamer() }
  function resetZamer() { setZamerNeeded(false); setZamerZone(null); setZamerAddress(''); setZamerCost(0); prevZamerAddress.current = '' }
  function selectZone(zone: 'city' | 'obl') { setZamerZone(zone); if (zone === 'city') { setZamerAddress('Речица / Гомель'); setZamerCost(0) } else { setZamerAddress('Гомельская обл.'); setZamerCost(prices.zamerGomelObl ?? DEFAULTS.zamerGomelObl) } }
  async function openCopy() { if (!items.length) { setNotice('Сначала добавьте изделие в заказ'); return } const text = composeText(); setDraft(text); setModal('copy'); try { await navigator.clipboard.writeText(text); setNotice('Расчет скопирован в буфер обмена') } catch { setNotice('Текст готов — скопируйте его из окна') } }
  async function copyGuide() { const guideText = (guide?: Guide, fallback?: Guide) => { const text = (guide?.text || fallback?.text || '').replace(/\\n/g, '\n'); const image = (guide?.image || '').trim(); return image ? `${text}\nСхема: ${image}` : text }; const h = guideText(prices.guideH, DEFAULTS.guideH); const v = guideText(prices.guideV, DEFAULTS.guideV); const text = ['Памятка по замеру жалюзи', '', 'Горизонтальные:', h, '', 'Вертикальные:', v].join('\n'); try { await navigator.clipboard.writeText(text); setNotice('Памятка по замеру скопирована в буфер обмена') } catch { setNotice('Не удалось скопировать памятку') } setTimeout(() => setNotice(''), 2400) }
  function saveOrder() { if (!items.length) { setNotice('Сначала добавьте изделие в заказ'); return } const text = composeText(); const saved = { id: crypto.randomUUID(), date: new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), customer: customer || 'Без имени', phone, delivery, places, postRate, total, items, text, installPrivate, installManual, zamerNeeded, zamerZone, zamerAddress, zamerCost }; const next = [saved, ...archive]; setArchive(next); localStorage.setItem('blinds-archive', JSON.stringify(next)); if (window.confirm('Расчет сохранен в архив. Очистить форму для нового клиента?')) newOrder(); else setNotice('Расчет сохранен в архив') }
  function loadOrder(entry: ArchiveEntry) { const nextDelivery = entry.delivery || 'city'; const entryHasHorizontal = (entry.items || []).some(x => x.kind === 'Горизонтальные'); const entryHasVertical = (entry.items || []).some(x => x.kind === 'Вертикальные'); const entryPlacesAuto = entryHasHorizontal && entryHasVertical ? 3 : entryHasVertical ? 2 : 1; skipAutoPlaces.current = nextDelivery === 'post' && (delivery !== nextDelivery || postPlacesAuto !== entryPlacesAuto); setItems(entry.items || []); setInstallPrivate(Boolean(entry.installPrivate)); setInstallManual(typeof entry.installManual === 'number' ? entry.installManual : null); setCustomer(entry.customer === 'Без имени' ? '' : entry.customer); setPhone(entry.phone || ''); setDelivery(nextDelivery); setPlaces(entry.places || 1); if (entry.postRate !== undefined) setPostRate(entry.postRate); const restoredZamer = { needed: Boolean(entry.zamerNeeded), zone: entry.zamerZone === 'city' || entry.zamerZone === 'obl' ? entry.zamerZone : null, address: typeof entry.zamerAddress === 'string' ? entry.zamerAddress : '', cost: Math.max(0, Number(entry.zamerCost) || 0) }; prevZamerAddress.current = restoredZamer.address.trim(); setZamerNeeded(restoredZamer.needed); setZamerZone(restoredZamer.zone); setZamerAddress(restoredZamer.address); setZamerCost(restoredZamer.cost); setZamerOpen(Boolean(restoredZamer.needed || restoredZamer.address || restoredZamer.cost > 0)); setWidth(''); setHeight(''); setQty(1); setModal(null); setNotice('Заказ загружен для редактирования'); setTimeout(() => setNotice(''), 2400) }
  async function refreshPrices() { setSyncing(true); try { const res = await fetch(CSV_URL, { cache: 'no-store' }); if (!res.ok) throw new Error(); const rows = parseCsv(await res.text()); const headers = rows.shift()?.map(x => x.trim().toLowerCase()) || []; const records = rows.map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim()]))); const active = records.filter(activeRow); setContacts(contactsFromRows(active)); const sheetPin = active.find(row => row.id === 'pin_code')?.value; if (sheetPin && /^\d{4}$/.test(sheetPin)) setPinCode(sheetPin); const next = pricesFromRows(active, prices); setPrices(next); setPostRate(next.postRate); setInstallManual(null); localStorage.setItem('blinds-prices', JSON.stringify(next)); setNotice('Прайс успешно обновлен'); setTimeout(() => setNotice(''), 2800) } catch { setContacts(DEFAULT_CONTACTS); setNotice('Не удалось обновить прайс. Проверьте подключение к интернету и доступность таблицы.'); setTimeout(() => setNotice(''), 3500) } finally { setSyncing(false) } }
  function updateMaterial(kindKey: 'horizontal' | 'vertical', id: string, patch: Partial<Material>) { const next = { ...prices, [kindKey]: prices[kindKey].map(x => x.id === id ? { ...x, ...patch } : x) }; setPrices(next); localStorage.setItem('blinds-prices', JSON.stringify(next)) }
  function updateTariff(key: 'mountPvh' | 'mountWall' | 'horBase' | 'horAdd' | 'horToilet' | 'verBase' | 'verAdd' | 'zamerGomelObl', value: number) { const next = { ...prices, [key]: value }; setPrices(next); localStorage.setItem('blinds-prices', JSON.stringify(next)) }
  function verifyPin() { if (pin === pinCode) { setPin(''); setPinError(''); setModal('settings') } else setPinError('Неверный PIN-код') }
  return <main className="app-shell">
    <header className="app-header"><div className="brand"><div className="brand-mark"><Blinds size={22}/></div><div><h1>Жалюзи</h1><p>ЧПУП «Домсервис», г. Речица</p></div></div><div className="header-actions"><button className="icon-button" aria-label="Архив" onClick={() => setModal('archive')}><Archive size={19}/><span>Архив</span></button><button className="icon-button" aria-label="Настройки" onClick={() => { setPin(''); setModal('pin') }}><Settings size={19}/><span>Настройки</span></button></div><div className="contact-list">{contacts.map(contact => <div className="contact-row" key={contact.id}><a className="contact-phone" href={`tel:+${contact.extra}`}>{contact.name}</a><a className="viber-contact" href={`viber://chat?number=${contact.extra}`} aria-label={`Открыть чат Viber: ${contact.name}`}><img src="https://thesvg.org/icons/viber/default.svg" alt="" aria-hidden="true"/></a></div>)}</div></header>
    <section className="delivery-wrap"><div className="section-kicker"><Truck size={15}/> ДОСТАВКА ЗАКАЗА</div><div className="segment"><button className={delivery === 'city' ? 'active' : ''} onClick={() => setDelivery('city')}>По городу <span>(Бесплатно)</span></button><button className={delivery === 'post' ? 'active' : ''} onClick={() => setDelivery('post')}>Доставка почтой <span>(РБ)</span></button></div>{delivery === 'city' && <div className="delivery-note"><Check size={16}/> Замер и доставка по городу — Бесплатно</div>}</section>
    <div className="workspace-grid"><section className="panel builder"><div className="panel-heading"><div><span className="section-kicker">КОНСТРУКТОР ОКНА</span><h2>Новое изделие</h2></div><button type="button" className={`step-icon step-icon-button ${zamerOpen ? 'active' : ''}`} aria-label="Замер и адрес" aria-expanded={zamerOpen} aria-controls="zamer-panel" onClick={() => setZamerOpen(v => !v)}><Ruler size={18}/></button></div>
      {zamerOpen && <section className="zamer-panel" id="zamer-panel" aria-label="Замер и адрес">
        <div className="zamer-head"><strong>Замер и адрес</strong><button type="button" className="zamer-close" aria-label="Закрыть панель «Замер и адрес»" onClick={() => setZamerOpen(false)}><X size={16}/></button></div>
        <label className="check-row zamer-check"><input type="checkbox" checked={zamerNeeded} onChange={e => setZamerNeeded(e.target.checked)}/><span>Требуется замер</span></label>
        <div className="zamer-zones"><button type="button" className={`zamer-zone ${zamerZone === 'city' ? 'selected' : ''}`} aria-pressed={zamerZone === 'city'} onClick={() => selectZone('city')}>Речица / Гомель <span>(0 руб.)</span></button><button type="button" className={`zamer-zone ${zamerZone === 'obl' ? 'selected' : ''}`} aria-pressed={zamerZone === 'obl'} onClick={() => selectZone('obl')}>Гомельская обл. <span>({prices.zamerGomelObl ?? DEFAULTS.zamerGomelObl} руб.)</span></button></div>
        <label className="zamer-field">Город / Адрес / Отделение почты<input type="text" value={zamerAddress} onChange={e => { setZamerAddress(e.target.value); setZamerZone(null) }} placeholder="Город, улица или номер ПВЗ"/></label>
        <label className="zamer-field">Стоимость выезда, руб.<input type="number" min="0" step="0.5" value={zamerNeeded ? zamerCost : 0} disabled={!zamerNeeded} onChange={e => setZamerCost(Math.max(0, Number(e.target.value) || 0))}/></label>
      </section>}
      <div className="field-label">Тип жалюзи</div><div className="segment type-segment"><button className={kind === 'Горизонтальные' ? 'active' : ''} onClick={() => setKind('Горизонтальные')}>Горизонтальные</button><button className={kind === 'Вертикальные' ? 'active' : ''} onClick={() => setKind('Вертикальные')}>Вертикальные</button></div>
      <div className="size-row"><label>Ширина, см<input type="number" min="1" inputMode="decimal" placeholder="Например, 120" value={width} onChange={e => setWidth(e.target.value)}/></label><label>Высота, см<input type="number" min="1" inputMode="decimal" placeholder="Например, 140" value={height} onChange={e => setHeight(e.target.value)}/></label></div>
      {kind === 'Горизонтальные' ? <p className="inline-hint area-hint"><Info size={15}/> Минимальная расчетная площадь — 0,80 м²</p> : <p className="inline-hint area-hint"><Info size={15}/> Расчетная высота — 150 см, минимальная площадь — 1,00 м²</p>}
      <div className="area-readout"><span>Расчетная площадь</span><strong>{w && h ? `${area.toFixed(2).replace('.', ',')} м²` : '— м²'}</strong></div>
      {kind === 'Вертикальные' && w > 300 && <p className="inline-hint warning"><Info size={15}/> Максимальная ширина одного карниза 300 см, потребуется разделить на 2 изделия</p>}
      <div className="field-label material-label">Материал <span>{kind === 'Горизонтальные' ? 'Цена за м²' : 'Выберите ткань'}</span></div>
      {kind === 'Горизонтальные' ? <div className="material-list">{materials.map(m => <button key={m.id} className={`material-option ${selected === m.id ? 'selected' : ''}`} onClick={() => setSelected(m.id)}><span className="swatch" style={{ backgroundImage: m.image ? `url(${m.image})` : undefined, backgroundColor: !m.image && m.id.includes('white') ? '#f9fafb' : !m.image && m.id.includes('metal') ? '#c7ccd0' : '#7f9aad' }}/><span className="material-name">{m.name}</span><strong>{rub(m.price)}<small>/м²</small></strong><span className="radio-dot"/></button>)}</div> : <div className="select-wrap"><select value={selected} onChange={e => setSelected(e.target.value)}>{materials.map(m => <option key={m.id} value={m.id}>{m.name}{m.price ? ` — ${rub(m.price)}/м²` : ` — ${m.note || 'Расчет по запросу менеджера'}`}</option>)}</select><ChevronDown size={17}/></div>}
      {material?.price === 0 && <div className="inline-hint"><Info size={15}/>{material.note || 'Расчет по запросу менеджера'}</div>}
      {kind === 'Вертикальные' && <><label className="check-row"><input type="checkbox" checked={arch} onChange={e => { const checked = e.target.checked; setArch(checked); if (!checked) setArchDepth('') }}/><span>Арка / волна / чередование цветов <small>(Бесплатно)</small></span></label><div className={`arch-options ${arch ? 'is-open' : ''}`} aria-hidden={!arch}><div className="arch-options-inner"><label className="arch-depth-field">Вырез арки (см)<div className="arch-depth-controls"><input type="number" min="0" step="any" inputMode="decimal" value={archDepth} onChange={e => setArchDepth(e.target.value)} disabled={!arch} aria-label="Вырез арки в сантиметрах"/><button type="button" onClick={() => setArchDepth('20')} disabled={!arch}>20 см</button><button type="button" onClick={() => setArchDepth('30')} disabled={!arch}>30 см</button></div></label></div></div><label className="arch-color-field">Пометка по цветам / чередование<input type="text" value={colorNote} onChange={e => setColorNote(e.target.value)} placeholder="Например: 3+2+центр зелен/салат/бел"/></label></>}
      {kind === 'Вертикальные' && <div className="mount-select"><span>Тип крепления в комплекте</span><div className="segment"><button className={mountType === 'Потолок' ? 'active' : ''} onClick={() => setMountType('Потолок')}>Потолок</button><button className={mountType === 'Стена' ? 'active' : ''} onClick={() => setMountType('Стена')}>Стена</button></div></div>}
      {delivery === 'city' ? <><div className="field-label install-label">Монтаж</div><div className="install-list">{(kind === 'Горизонтальные' ? [INSTALL_NONE, INSTALL_PVH, INSTALL_COMPLEX] : [INSTALL_NONE, INSTALL_VERTICAL]).map(opt => <button key={opt} className={`install-choice ${install === opt ? 'selected' : ''}`} onClick={() => setInstall(opt)}><span>{opt}</span>{install === opt && <Check size={16}/>}</button>)}</div></> : kind === 'Горизонтальные' ? <p className="delivery-note compact"><Info size={15}/> Пластиковые крепления на створку входят в стандартную комплектацию</p> : null}
      <div className="builder-bottom"><div className="quantity-control"><button aria-label="Уменьшить количество" onClick={() => setQty(Math.max(1, qty - 1))}><Minus size={16}/></button><span>{qty} <small>шт.</small></span><button aria-label="Увеличить количество" onClick={() => setQty(qty + 1)}><Plus size={16}/></button></div>{formula && <span className="calc-formula">{formula}</span>}<div className="unit-price">Стоимость <strong>{material?.price ? rubByKind(kind, currentCost) : 'по запросу'}</strong></div></div>
      <button className="primary-button" onClick={addItem}><Plus size={18}/> Добавить изделие в заказ</button>
    </section>
    <section className="right-column"><section className="panel order-panel"><div className="panel-heading order-heading"><div><span className="section-kicker">ВАШ РАСЧЕТ</span><h2>Заказ <span className="order-count-summary">Позиций: {items.length} - {items.reduce((sum, item) => sum + item.qty, 0)} шт.</span></h2></div><button className="text-button" onClick={newOrder}>Новый заказ</button></div>
      {!items.length ? <div className="empty-order"><div className="empty-icon"><PackageCheck size={23}/></div><strong>Заказ пока пуст</strong><span>Добавьте первое изделие — расчет появится здесь</span></div> : <div className="order-items">{pricedItems.map((item, i) => <article className="order-item" key={item.id}><div className="item-top"><span className="item-number">{String(i + 1).padStart(2, '0')}</span><div className="item-title"><strong>{item.kind}</strong><span>{item.width} × {item.height} см · {item.material.name}</span>{(item.arch || item.colorNote) && <small className="arch-description">{item.arch ? (item.archDepth || item.colorNote ? formatArchDetails(item) : 'Арка / волна / чередование цветов') : `Цвета: ${item.colorNote}`}</small>}{delivery === 'post' && item.kind === 'Вертикальные' && <small>Крепление: {item.mountType}</small>}{item.installLabel !== INSTALL_NONE && <small>Монтаж: {item.installLabel}</small>}</div><button className="remove-button" aria-label="Удалить изделие" onClick={() => { setItems(items.filter(x => x.id !== item.id)); setInstallManual(null) }}><Trash2 size={16}/></button></div><div className="item-bottom"><span>{item.qty} шт. · {item.material.price ? rubByKind(item.kind, item.roundedUnit) + ' / шт.' : 'по запросу'}</span><strong>{rubByKind(item.kind, item.total)}</strong></div></article>)}</div>}
      {delivery === 'post' && <><div className="post-fields order-post-fields"><label>Кол-во мест<input type="number" min="1" value={places} onChange={e => setPlaces(Math.max(1, Number(e.target.value) || 1))}/></label><label>Тариф за место (руб.)<input type="number" min="0" step="0.5" value={postRate} onChange={e => { const value = Math.max(0, Number(e.target.value) || 0); setPostRate(value); const next = { ...prices, postRate: value }; setPrices(next); localStorage.setItem('blinds-prices', JSON.stringify(next)) }}/></label><p><Info size={14}/> {postPlacesAuto === 3 ? 'Горизонтальные и карнизы пакуются отдельно' : `Автоподстановка: ${postPlacesAuto} ${postPlacesAuto === 1 ? 'место' : 'места'} по составу заказа`}</p></div><div className="post-summary"><span>Упаковка и почта <small>{places} × {rub(postRate)}</small></span><strong>{rub(places * postRate)}</strong></div></>}
      {zamerNeeded && <div className="post-summary zamer-summary"><span>Выезд на замер{zamerAddress.trim() ? <small>{zamerAddress.trim()}</small> : null}</span><strong>{rub(zamerCost)}</strong></div>}
      {delivery === 'city' && <div className="install-block"><div className="install-block-head"><strong>Монтаж</strong><label className="check-row install-private-check"><input type="checkbox" checked={installPrivate} onChange={e => { setInstallPrivate(e.target.checked); setInstallManual(null) }}/><span>Частный клиент</span></label></div><label className="install-sum-field">Сумма монтажа, руб.<input type="number" min="0" step="0.5" inputMode="decimal" value={installSum} onChange={e => setInstallManual(Math.max(0, Number(e.target.value) || 0))}/></label>{installAuto.formula && <p className="install-formula">{installAuto.formula}</p>}</div>}
      <div className="total-box"><div><strong>Итого</strong><small>Сумма до округления: {rub(preRound)}</small></div><b>{formatTotal(total)}</b></div>
      <label className="client-field">Имя клиента / Адрес объекта<input type="text" placeholder="Имя и адрес" value={customer} onChange={e => setCustomer(e.target.value)}/></label><label className="client-field">Телефон клиента<input type="tel" placeholder="+375 (__) ___-__-__" value={phone} onChange={e => setPhone(e.target.value)}/></label>
      <div className="order-actions"><div className="copy-row"><button className="secondary-button" onClick={openCopy}><Copy size={17}/> Скопировать расчет для клиента</button><button className="secondary-button compact-button" onClick={copyGuide}><Ruler size={16}/> Скопировать памятку по замеру</button></div><button className="save-button" onClick={saveOrder}><Save size={17}/> Сохранить расчет</button></div>
    </section>
    </section></div>
    <footer className="app-footer">ЧПУП «Домсервис» · Речица <span>Внутренний расчет менеджера</span></footer>
    {notice && <div className="toast" role="status"><Check size={16}/>{notice}</div>}
    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null) }}><section className={`modal ${modal === 'settings' ? 'settings-modal' : ''}`} role="dialog" aria-modal="true"><button className="modal-close" aria-label="Закрыть" onClick={() => setModal(null)}><X size={19}/></button>
      {modal === 'pin' && <><div className="modal-icon"><Settings size={21}/></div><span className="section-kicker">ДОСТУП МЕНЕДЖЕРА</span><h2>Настройки</h2><p className="modal-description">Введите PIN-код для доступа к прайсу</p><label className="client-field">PIN-код<input autoFocus type="password" inputMode="numeric" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter') verifyPin() }} placeholder="••••"/></label>{pinError && <p className="error-text">{pinError}</p>}<button className="primary-button" onClick={verifyPin}>Продолжить</button></>}
      {modal === 'settings' && <><span className="section-kicker">УПРАВЛЕНИЕ ПРАЙСОМ</span><h2>Настройки</h2><button className="secondary-button refresh-button" onClick={refreshPrices} disabled={syncing}><RefreshCw size={16} className={syncing ? 'spin' : ''}/>{syncing ? 'Обновляем прайс…' : 'Обновить прайс из Google Таблицы'}</button><p className="settings-caption">Изменения сохраняются на этом устройстве и доступны без интернета.</p><div className="settings-scroll"><h3>Горизонтальные</h3>{prices.horizontal.map(m => <div className="edit-material" key={m.id}><span>{m.name}</span><label>Цена, руб./м²<input type="number" step="0.1" value={m.price} onChange={e => updateMaterial('horizontal', m.id, { price: Number(e.target.value) })}/></label><label className="upload-label">Фото<input type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) { const reader = new FileReader(); reader.onload = () => updateMaterial('horizontal', m.id, { image: String(reader.result) }); reader.readAsDataURL(file) } }}/></label></div>)}<h3>Вертикальные</h3>{prices.vertical.map(m => <div className="edit-material" key={m.id}><span>{m.name}</span><label>Цена, руб./м²<input type="number" step="0.1" value={m.price} onChange={e => updateMaterial('vertical', m.id, { price: Number(e.target.value) })}/></label><label className="upload-label">Фото<input type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) { const reader = new FileReader(); reader.onload = () => updateMaterial('vertical', m.id, { image: String(reader.result) }); reader.readAsDataURL(file) } }}/></label></div>)}<h3>Тарифы</h3><div className="tariff-grid"><label>Монтаж на окно ПВХ (поштучно)<input type="number" value={prices.mountPvh} onChange={e => updateTariff('mountPvh', Number(e.target.value))}/></label><label>Установка вертикальных (поштучно)<input type="number" value={prices.mountWall} onChange={e => updateTariff('mountWall', Number(e.target.value))}/></label><label>Сложный монтаж (гориз., поштучно)<input type="number" value={prices.horToilet} onChange={e => updateTariff('horToilet', Number(e.target.value))}/></label><label>1-е изделие гориз. (лесенка)<input type="number" value={prices.horBase} onChange={e => updateTariff('horBase', Number(e.target.value))}/></label><label>Следующее гориз. (+)<input type="number" value={prices.horAdd} onChange={e => updateTariff('horAdd', Number(e.target.value))}/></label><label>1-е изделие верт. (лесенка)<input type="number" value={prices.verBase} onChange={e => updateTariff('verBase', Number(e.target.value))}/></label><label>Следующее верт. (+)<input type="number" value={prices.verAdd} onChange={e => updateTariff('verAdd', Number(e.target.value))}/></label><label>Выезд на замер (Гомельская обл.)<input type="number" value={prices.zamerGomelObl} onChange={e => updateTariff('zamerGomelObl', Number(e.target.value))}/></label></div></div><button className="primary-button" onClick={() => setModal(null)}>Готово</button></>}
      {modal === 'archive' && <><span className="section-kicker">СОХРАНЕННЫЕ РАСЧЕТЫ</span><h2>Архив <span className="count-badge">{archive.length}</span></h2>{archive.length ? <div className="archive-list">{archive.map(entry => <article className="archive-entry" key={entry.id} onClick={() => loadOrder(entry)}><div className="archive-customer"><strong>{entry.customer}</strong><small>{[archivePhone(entry.phone), archiveDate(entry.date)].filter(Boolean).join(' · ')}</small></div><div className="archive-actions"><b>{formatTotal(entry.total)}</b><button title="Загрузить в калькулятор" aria-label="Загрузить в калькулятор" onClick={e => { e.stopPropagation(); loadOrder(entry) }}><Copy size={16}/></button><button title="Удалить расчет" aria-label="Удалить расчет" onClick={e => { e.stopPropagation(); const next = archive.filter(x => x.id !== entry.id); setArchive(next); localStorage.setItem('blinds-archive', JSON.stringify(next)) }}><Trash2 size={16}/></button></div><small className="archive-quantity">{archiveQuantitySummary(entry.items || [])}</small></article>)}</div> : <div className="empty-order archive-empty"><div className="empty-icon"><Archive size={23}/></div><strong>Архив пока пуст</strong><span>Сохраненные расчеты появятся здесь</span></div>}</>}
      {modal === 'copy' && <><span className="section-kicker">ТЕКСТ ДЛЯ КЛИЕНТА</span><h2>Расчет готов</h2><p className="modal-description">Текст скопирован. При необходимости отредактируйте его перед отправкой.</p><textarea className="copy-text" value={draft} onChange={e => setDraft(e.target.value)}/><button className="primary-button" onClick={async () => { try { await navigator.clipboard.writeText(draft); setNotice('Текст скопирован') } catch { setNotice('Выделите и скопируйте текст вручную') } setModal(null) }}><Copy size={17}/> Скопировать текст</button><button className="secondary-button viber-send-button" onClick={async () => { try { await navigator.clipboard.writeText(draft) } catch { setNotice('Не удалось скопировать текст — отправка продолжится') } let number = phone.replace(/\D/g, ''); if (number.length === 9) number = `375${number}`; else if (number.length === 11 && number.startsWith('80')) number = `375${number.slice(2)}`; const target = number ? `viber://chat?number=${number}` : `viber://forward?text=${encodeURIComponent(draft)}`; window.location.href = target }}><Phone size={17}/> Отправить в Viber</button></>}
    </section></div>}
  </main>
}
