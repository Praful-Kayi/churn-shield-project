import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ContractType,
  RetentionOffer,
  UpliftSegment,
} from '../types/domain';
import { formatINR } from '../utils/currency';

interface OfferModalProps {
  open: boolean;
  editingOffer: RetentionOffer | null;
  onClose: () => void;
  onSave: (offer: RetentionOffer) => void;
}

const CATEGORIES: RetentionOffer['category'][] = ['Discount', 'Upgrade', 'Service', 'Loyalty'];
const CHANNELS: RetentionOffer['channel'][] = [
  'App Push',
  'SMS + WhatsApp',
  'Account Call',
  'Email',
];
const ALL_CONTRACTS: ContractType[] = ['Month-to-month', 'One year', 'Two year'];
const ALL_SEGMENTS: UpliftSegment[] = [
  'Persuadable',
  'Sure Thing',
  'Lost Cause',
  'Sleeping Dog',
];

export const OfferModal: React.FC<OfferModalProps> = ({
  open,
  editingOffer,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RetentionOffer['category']>('Discount');
  const [discountValueINR, setDiscountValueINR] = useState(500);
  const [fulfillmentCostINR, setFulfillmentCostINR] = useState(80);
  const [upliftMultiplier, setUpliftMultiplier] = useState(1.15);
  const [channel, setChannel] = useState<RetentionOffer['channel']>('SMS + WhatsApp');
  const [durationMonths, setDurationMonths] = useState(3);
  const [maxRecipientsInput, setMaxRecipientsInput] = useState('');
  const [eligibleContracts, setEligibleContracts] = useState<ContractType[]>([
    'Month-to-month',
    'One year',
  ]);
  const [targetSegments, setTargetSegments] = useState<UpliftSegment[]>(['Persuadable']);
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingOffer) {
      setName(editingOffer.name);
      setDescription(editingOffer.description);
      setCategory(editingOffer.category);
      setDiscountValueINR(editingOffer.discountValueINR);
      setFulfillmentCostINR(editingOffer.fulfillmentCostINR);
      setUpliftMultiplier(editingOffer.upliftMultiplier);
      setChannel(editingOffer.channel);
      setDurationMonths(editingOffer.durationMonths);
      setMaxRecipientsInput(
        typeof editingOffer.maxRecipients === 'number' && editingOffer.maxRecipients > 0
          ? String(editingOffer.maxRecipients)
          : '',
      );
      setEligibleContracts(editingOffer.eligibleContracts);
      setTargetSegments(editingOffer.targetSegments);
      setActive(editingOffer.active);
    } else {
      setName('');
      setDescription('');
      setCategory('Discount');
      setDiscountValueINR(450);
      setFulfillmentCostINR(75);
      setUpliftMultiplier(1.2);
      setChannel('SMS + WhatsApp');
      setDurationMonths(3);
      setMaxRecipientsInput('');
      setEligibleContracts(['Month-to-month', 'One year']);
      setTargetSegments(['Persuadable']);
      setActive(true);
    }
    setError(null);
  }, [open, editingOffer]);

  if (!open) return null;

  const toggleContract = (contract: ContractType) => {
    setEligibleContracts((prev) =>
      prev.includes(contract) ? prev.filter((c) => c !== contract) : [...prev, contract],
    );
  };

  const toggleSegment = (segment: UpliftSegment) => {
    setTargetSegments((prev) =>
      prev.includes(segment) ? prev.filter((s) => s !== segment) : [...prev, segment],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Offer name is required.');
      return;
    }
    if (!Number.isFinite(discountValueINR) || discountValueINR < 0) {
      setError('Discount value must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(fulfillmentCostINR) || fulfillmentCostINR < 0) {
      setError('Fulfillment cost must be 0 or greater.');
      return;
    }
    if (discountValueINR + fulfillmentCostINR <= 0) {
      setError('Combined discount and fulfillment cost must be greater than ₹0.');
      return;
    }
    if (!Number.isFinite(upliftMultiplier) || upliftMultiplier < 0.2 || upliftMultiplier > 2.5) {
      setError('Uplift multiplier must be between 0.2 and 2.5.');
      return;
    }
    if (eligibleContracts.length === 0) {
      setError('Select at least one eligible contract type.');
      return;
    }
    if (targetSegments.length === 0) {
      setError('Select at least one target uplift segment.');
      return;
    }

    const trimmedCap = maxRecipientsInput.trim();
    let parsedMaxRecipients: number | undefined;
    if (trimmedCap !== '') {
      const capNum = Number(trimmedCap);
      if (!Number.isFinite(capNum) || capNum < 1) {
        setError('Max recipients cap must be a positive number or left blank for unlimited.');
        return;
      }
      parsedMaxRecipients = Math.round(capNum);
    }

    onSave({
      id: editingOffer ? editingOffer.id : `off-${Date.now()}`,
      name: trimmedName,
      description:
        description.trim() ||
        `${category} retention offer delivered via ${channel} for ${durationMonths} months.`,
      category,
      discountValueINR: Math.round(discountValueINR),
      fulfillmentCostINR: Math.round(fulfillmentCostINR),
      upliftMultiplier: Number(upliftMultiplier.toFixed(2)),
      channel,
      durationMonths: Math.max(1, Math.min(24, Math.round(durationMonths))),
      maxRecipients: parsedMaxRecipients,
      eligibleContracts,
      targetSegments,
      active,
    });
    onClose();
  };

  const totalCost = Math.max(0, (Number(discountValueINR) || 0) + (Number(fulfillmentCostINR) || 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white border border-[#E4E7EC] rounded-lg shadow-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E7EC]">
          <div>
            <h2 id="offer-modal-title" className="font-display text-lg font-bold text-[#0F172A]">
              {editingOffer ? 'Edit Retention Offer' : 'Add Retention Offer'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Changes immediately recalculate assignments and portfolio ROI in INR.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer modal"
            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="offer-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                Offer Name
              </label>
              <input
                id="offer-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 20% Festive Tariff Credit"
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>

            <div>
              <label htmlFor="offer-category" className="block text-xs font-medium text-[#0F172A] mb-1">
                Category
              </label>
              <select
                id="offer-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RetentionOffer['category'])}
                className="w-full rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="offer-desc" className="block text-xs font-medium text-[#0F172A] mb-1">
              Description
            </label>
            <textarea
              id="offer-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of who this offer targets and why it prevents churn."
              className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="offer-discount" className="block text-xs font-medium text-[#0F172A] mb-1">
                Discount Value (₹)
              </label>
              <input
                id="offer-discount"
                type="number"
                min={0}
                step={10}
                value={discountValueINR}
                onChange={(e) => setDiscountValueINR(Number(e.target.value))}
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="offer-cost" className="block text-xs font-medium text-[#0F172A] mb-1">
                Fulfillment Cost (₹)
              </label>
              <input
                id="offer-cost"
                type="number"
                min={0}
                step={5}
                value={fulfillmentCostINR}
                onChange={(e) => setFulfillmentCostINR(Number(e.target.value))}
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="offer-multiplier" className="block text-xs font-medium text-[#0F172A] mb-1">
                Uplift Multiplier (×)
              </label>
              <input
                id="offer-multiplier"
                type="number"
                min={0.2}
                max={2.5}
                step={0.05}
                value={upliftMultiplier}
                onChange={(e) => setUpliftMultiplier(Number(e.target.value))}
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md bg-[#F7F8FA] border border-[#E4E7EC] px-3.5 py-2.5 text-xs">
            <span className="text-[#475569]">Combined unit cost per accepted offer</span>
            <span className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              {formatINR(totalCost)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="offer-channel" className="block text-xs font-medium text-[#0F172A] mb-1">
                Delivery Channel
              </label>
              <select
                id="offer-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as RetentionOffer['channel'])}
                className="w-full rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="offer-duration" className="block text-xs font-medium text-[#0F172A] mb-1">
                Duration (Months)
              </label>
              <input
                id="offer-duration"
                type="number"
                min={1}
                max={24}
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="offer-max-recipients" className="block text-xs font-medium text-[#0F172A] mb-1">
                Max Recipients Cap
              </label>
              <input
                id="offer-max-recipients"
                type="number"
                min={1}
                max={1200}
                value={maxRecipientsInput}
                onChange={(e) => setMaxRecipientsInput(e.target.value)}
                placeholder="Unlimited"
                className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#0F172A]">Eligible Contracts</legend>
              <div className="space-y-1.5">
                {ALL_CONTRACTS.map((c) => (
                  <label key={c} className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eligibleContracts.includes(c)}
                      onChange={() => toggleContract(c)}
                      className="h-4 w-4 accent-[#0F5C5C]"
                    />
                    <span>{c}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#0F172A]">Target Uplift Segments</legend>
              <div className="space-y-1.5">
                {ALL_SEGMENTS.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={targetSegments.includes(s)}
                      onChange={() => toggleSegment(s)}
                      className="h-4 w-4 accent-[#0F5C5C]"
                    />
                    <span>{s}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <label className="flex items-center gap-2 pt-2 text-sm text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 accent-[#0F5C5C]"
            />
            <span>Include offer in active optimization runs</span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E4E7EC] bg-[#F7F8FA]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#E4E7EC] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4747]"
          >
            {editingOffer ? 'Save Changes' : 'Create Offer'}
          </button>
        </div>
      </form>
    </div>
  );
};
