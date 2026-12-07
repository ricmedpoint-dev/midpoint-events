import { useState, useEffect, useRef } from 'react';
import { X, Upload, Globe, MapPin, Trash2, Video, Grid3X3 } from 'lucide-react';
import {
  addExhibitor,
  updateExhibitor,
  deleteExhibitor,
  getFloorPlan,
  isBoothVacantForSync,
  assignExhibitorToFloorPlanBooth,
  unassignExhibitorFromFloorPlan
} from '../firebase/firestore';
import { ALL_COUNTRIES } from '../utils/countries';

export { ALL_COUNTRIES };

export const SPONSOR_TYPES = [
  'Main Sponsor',
  'Strategic Partner/s',
  'Platinum Sponsor/s',
  'Gold Sponsor/s',
  'Silver Sponsor/s',
  'Bronze Sponsor/s',
  'Participations',
  'Others (Please specify)'
];

const MAX_LOGO_BASE64_LENGTH = 350000;  // ~350 KB
const MAX_COVER_BASE64_LENGTH = 450000; // ~450 KB (logo + cover stay safely under Firestore's 1 MiB doc limit)

const normalizeWebsiteUrl = (url) => {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export default function ExhibitorAdminModal({
  isOpen,
  onClose,
  eventId,
  exhibitor = null,
  exhibitors = [],
  onSaved,
  sponsorTiers = null
}) {
  const defaultTier = sponsorTiers?.[0]?.label || 'Participations';

  const [formData, setFormData] = useState({
    name: '',
    shortName: '',
    sponsorType: defaultTier,
    otherSponsorType: '',
    logo: '',
    image: '',
    country: '',
    website: '',
    videoUrl: '',
    description: '',
    isExhibitor: true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [processingField, setProcessingField] = useState(null); // 'logo' | 'image' | null

  // Floor plan booth assignment state
  const [availableBooths, setAvailableBooths] = useState([]);
  const [hasFloorPlan, setHasFloorPlan] = useState(false);
  const [boothsLoading, setBoothsLoading] = useState(false);
  const [selectedBoothId, setSelectedBoothId] = useState('');
  const [initialBoothId, setInitialBoothId] = useState('');

  const initializedRef = useRef(false);
  const prevExhibitorIdRef = useRef(null);

  // Initialize form only when modal opens or switches to a different exhibitor
  // (avoids wiping admin input if sponsorTiers refreshes in the background)
  useEffect(() => {
    if (!isOpen) {
      initializedRef.current = false;
      prevExhibitorIdRef.current = null;
      return;
    }

    const currentExId = exhibitor?.id || null;
    if (initializedRef.current && prevExhibitorIdRef.current === currentExId) {
      return;
    }
    initializedRef.current = true;
    prevExhibitorIdRef.current = currentExId;

    if (exhibitor) {
      setFormData({
        name: exhibitor.name || '',
        shortName: exhibitor.shortName || '',
        sponsorType: exhibitor.sponsorType || 'Participations',
        otherSponsorType: exhibitor.otherSponsorType || '',
        logo: exhibitor.logo || '',
        image: exhibitor.image || '',
        country: exhibitor.country || '',
        website: exhibitor.website || '',
        videoUrl: exhibitor.videoUrl || '',
        description: exhibitor.description || '',
        isExhibitor: exhibitor.isExhibitor !== false
      });
    } else {
      setFormData({
        name: '',
        shortName: '',
        sponsorType: sponsorTiers?.[0]?.label || 'Participations',
        otherSponsorType: '',
        logo: '',
        image: '',
        country: '',
        website: '',
        videoUrl: '',
        description: '',
        isExhibitor: true
      });
    }
  }, [exhibitor, isOpen, sponsorTiers]);

  // Load available booths from the event's floor plan whenever modal opens
  useEffect(() => {
    if (!isOpen || !eventId) {
      setAvailableBooths([]);
      setHasFloorPlan(false);
      setSelectedBoothId('');
      setInitialBoothId('');
      return;
    }

    let cancelled = false;
    setBoothsLoading(true);
    getFloorPlan(eventId)
      .then((fp) => {
        if (cancelled) return;
        const allBooths = Array.isArray(fp?.booths) ? fp.booths : [];
        setHasFloorPlan(allBooths.length > 0);

        const exId = exhibitor?.id || null;
        const exNameLower = (exhibitor?.name || '').trim().toLowerCase();

        // Check if this exhibitor is already assigned to a booth (when editing)
        const currentBooth = exhibitor
          ? allBooths.find(
              (b) =>
                (exId && b.exhibitorId && b.exhibitorId === exId) ||
                (!b.exhibitorId && exNameLower && String(b.name || '').trim().toLowerCase() === exNameLower)
            )
          : null;

        const currentId = currentBooth?.id || '';
        setSelectedBoothId(currentId);
        setInitialBoothId(currentId);

        // Only include vacant booths (plus the exhibitor's own current booth when editing)
        const selectable = allBooths
          .filter((b) => isBoothVacantForSync(b) || (currentId && b.id === currentId))
          .sort((a, b) =>
            String(a.boothNumber || '').localeCompare(String(b.boothNumber || ''), undefined, { numeric: true })
          );

        setAvailableBooths(selectable);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Failed to load floor plan booths:', err);
        setAvailableBooths([]);
        setHasFloorPlan(false);
        setSelectedBoothId('');
        setInitialBoothId('');
      })
      .finally(() => {
        if (!cancelled) setBoothsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, eventId, exhibitor]);

  if (!isOpen) return null;

  const trimCanvas = (canvas) => {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    let minX = width, minY = height, maxX = 0, maxY = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        const r = data[index], g = data[index + 1], b = data[index + 2], a = data[index + 3];

        // If not transparent and not pure white
        const isTransparent = a < 10;
        const isWhite = r > 250 && g > 250 && b > 250;

        if (!isTransparent && !isWhite) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return canvas;

    // Add a small padding (5%)
    const padding = Math.round((maxX - minX) * 0.05);
    minX = Math.max(0, minX - padding);
    minY = Math.max(0, minY - padding);
    maxX = Math.min(width - 1, maxX + padding);
    maxY = Math.min(height - 1, maxY + padding);

    const trimmedWidth = maxX - minX + 1;
    const trimmedHeight = maxY - minY + 1;
    const trimmedCanvas = document.createElement('canvas');
    trimmedCanvas.width = trimmedWidth;
    trimmedCanvas.height = trimmedHeight;
    trimmedCanvas.getContext('2d').drawImage(canvas, minX, minY, trimmedWidth, trimmedHeight, 0, 0, trimmedWidth, trimmedHeight);
    return trimmedCanvas;
  };

  const compressImage = (file, maxWidth = 800, isLogo = false, maxBase64Length = MAX_COVER_BASE64_LENGTH) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.readAsDataURL(file);
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported or corrupted image format. Please use PNG, JPG, or WebP.'));
        img.src = e.target.result;
        img.onload = () => {
          try {
            let canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);

            // Auto-trim logos to remove excess white space
            if (isLogo) {
              canvas = trimCanvas(canvas);
            }

            let width = canvas.width;
            let height = canvas.height;

            if (width > maxWidth) {
              height = Math.max(1, Math.round(height * (maxWidth / width)));
              width = maxWidth;
            }

            const isTransparent = file.type === 'image/png' || file.type === 'image/svg+xml';
            let outputType = isTransparent ? 'image/png' : 'image/jpeg';

            const process = (w, h, type, q) => {
              const outCanvas = document.createElement('canvas');
              outCanvas.width = Math.max(1, Math.round(w));
              outCanvas.height = Math.max(1, Math.round(h));
              const outCtx = outCanvas.getContext('2d');
              if (type === 'image/jpeg') {
                outCtx.fillStyle = '#ffffff';
                outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
              } else {
                outCtx.clearRect(0, 0, outCanvas.width, outCanvas.height);
              }
              outCtx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
              return outCanvas.toDataURL(type, q);
            };

            let quality = outputType === 'image/png' ? 1.0 : 0.75;
            let dataUrl = process(width, height, outputType, quality);

            let attempts = 0;
            while (dataUrl.length > maxBase64Length && attempts < 8) {
              attempts++;
              width *= 0.8;
              height *= 0.8;
              if (outputType === 'image/jpeg') {
                quality = Math.max(0.25, quality - 0.1);
              } else if (attempts >= 4) {
                // Fallback to JPEG if transparent PNG still exceeds the Firestore size budget
                outputType = 'image/jpeg';
                quality = 0.75;
              }
              dataUrl = process(width, height, outputType, quality);
            }

            if (dataUrl.length > maxBase64Length) {
              reject(new Error('Image is still too large after compression. Please choose a smaller image.'));
              return;
            }

            resolve(dataUrl);
          } catch (err) {
            reject(err);
          }
        };
      };
    });
  };

  const transformVideoUrl = (url) => {
    if (!url) return '';
    // YouTube
    const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;

    // Google Drive
    const gdMatch = url.match(/drive\.google\.com\/file\/d\/([^\/\?\&]+)/) || url.match(/id=([^\/\?\&]+)/);
    if (gdMatch && (url.includes('drive.google.com') || url.includes('docs.google.com'))) {
      return `https://drive.google.com/file/d/${gdMatch[1]}/preview`;
    }
    return url;
  };

  const processImageFile = async (file, field) => {
    if (!file) return;
    const isLogo = field === 'logo';
    setProcessingField(field);
    try {
      const base64 = await compressImage(
        file,
        isLogo ? 400 : 1000,
        isLogo,
        isLogo ? MAX_LOGO_BASE64_LENGTH : MAX_COVER_BASE64_LENGTH
      );
      setFormData(prev => ({ ...prev, [field]: base64 }));
    } catch (err) {
      alert(err.message || 'Failed to process image.');
    } finally {
      setProcessingField(null);
    }
  };

  const handleFileUpload = async (e, field) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Allow re-selecting the same file
    if (!file) return;
    await processImageFile(file, field);
  };

  const handlePaste = async (e, field) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        await processImageFile(file, field);
        break;
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (processingField) return alert('Please wait for image processing to finish.');
    if (!eventId) return alert('Event details are still loading. Please try again in a moment.');

    const trimmedName = formData.name.trim();
    if (!trimmedName) return alert('Exhibitor name is required.');
    if (!formData.logo) return alert('Logo is required.');

    // Warn on duplicate exhibitor name within the same event
    const duplicate = exhibitors.find(
      (ex) =>
        ex.id !== exhibitor?.id &&
        String(ex.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate && !window.confirm(`An exhibitor named "${duplicate.name}" already exists for this event. Add anyway?`)) {
      return;
    }

    setIsSubmitting(true);
    try {
      const data = {
        ...formData,
        name: trimmedName,
        shortName: (formData.shortName || '').trim(),
        website: normalizeWebsiteUrl(formData.website),
        eventId,
        videoUrl: transformVideoUrl(formData.videoUrl.trim())
      };

      let savedExhibitorId = exhibitor?.id || null;
      if (savedExhibitorId) {
        await updateExhibitor(savedExhibitorId, data);
      } else {
        savedExhibitorId = await addExhibitor(data);
      }

      // Sync floor plan booth assignment if a booth was selected, changed, unassigned, or exhibitor metadata updated
      const shouldSyncBooth = Boolean(selectedBoothId || initialBoothId);
      if (shouldSyncBooth) {
        try {
          await assignExhibitorToFloorPlanBooth(eventId, selectedBoothId || null, {
            id: savedExhibitorId,
            name: trimmedName,
            shortName: data.shortName,
            prevName: exhibitor?.name || trimmedName,
            logo: data.logo,
            sponsorType: data.sponsorType
          });
        } catch (boothErr) {
          alert(
            `Exhibitor saved, but floor plan booth assignment could not be completed: ${boothErr.message}`
          );
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      alert('Failed to save exhibitor: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this exhibitor?')) return;
    setIsSubmitting(true);
    try {
      await deleteExhibitor(exhibitor.id);
      if (eventId) {
        try {
          await unassignExhibitorFromFloorPlan(eventId, exhibitor.id, exhibitor.name);
        } catch (boothErr) {
          console.warn('Could not clear booth assignment after exhibitor delete:', boothErr);
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const tierOptions = (sponsorTiers && sponsorTiers.length > 0)
    ? [...sponsorTiers]
    : SPONSOR_TYPES.map(t => ({ label: t }));
  if (formData.sponsorType && !tierOptions.some(t => t.label === formData.sponsorType)) {
    tierOptions.push({ id: 'current-tier', label: formData.sponsorType });
  }

  const countryOptions = [...ALL_COUNTRIES];
  if (formData.country && !countryOptions.includes(formData.country)) {
    countryOptions.push(formData.country);
  }

  return (
    <div className="exhibitor-modal-overlay" onClick={onClose}>
      <div className="exhibitor-modal-container" onClick={e => e.stopPropagation()}>
        <button type="button" className="close-modal-btn" onClick={onClose}><X size={20} /></button>

        <form className="exhibitor-form" onSubmit={handleSubmit}>
          <h3 style={{ marginBottom: '20px', color: 'var(--color-primary)' }}>
            {exhibitor ? 'Edit Exhibitor' : 'Add New Exhibitor'}
          </h3>

          <div className="exhibitor-form-row">
            <div className="form-group">
              <label>Exhibitor Name *</label>
              <input
                required
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Company Name"
              />
            </div>

            <div className="form-group">
              <label>Short Name / Abbreviation (Optional)</label>
              <input
                value={formData.shortName}
                onChange={e => setFormData(prev => ({ ...prev, shortName: e.target.value }))}
                placeholder="e.g., AUS, BUiD, HCT"
              />
              <small style={{ display: 'block', marginTop: '5px', color: '#666', fontSize: '0.75rem' }}>
                Shown on the floor plan booth if set; otherwise auto-abbreviated when long.
              </small>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <input
                type="checkbox"
                checked={formData.isExhibitor}
                onChange={e => setFormData(prev => ({ ...prev, isExhibitor: e.target.checked }))}
                style={{ width: '20px', height: '20px', cursor: 'pointer', flexShrink: 0 }}
              />
              <span style={{ fontWeight: '600', color: 'var(--color-gray-800)' }}>Exhibitor?</span>
              <small style={{ color: '#666', fontWeight: '400' }}>(Will be counted in Exhibitor & Country stats)</small>
            </label>
          </div>

          <div className="exhibitor-form-row">
            <div className="form-group">
              <label>Sponsor Type</label>
              <select
                value={formData.sponsorType}
                onChange={e => setFormData(prev => ({ ...prev, sponsorType: e.target.value }))}
              >
                {tierOptions.map(tier => (
                  <option key={tier.id || tier.label} value={tier.label}>{tier.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Assign Booth (Floor Plan)</label>
              <div style={{ position: 'relative' }}>
                <Grid3X3 size={16} style={{ position: 'absolute', left: '10px', top: '14px', color: '#888', zIndex: 1, pointerEvents: 'none' }} />
                <select
                  style={{ paddingLeft: '35px' }}
                  value={selectedBoothId}
                  onChange={e => setSelectedBoothId(e.target.value)}
                  disabled={boothsLoading || !hasFloorPlan || availableBooths.length === 0}
                >
                  {boothsLoading ? (
                    <option value="">Loading booths...</option>
                  ) : !hasFloorPlan ? (
                    <option value="">No floor plan yet</option>
                  ) : availableBooths.length === 0 ? (
                    <option value="">No available booths</option>
                  ) : (
                    <>
                      <option value="">No Booth Assigned (Optional)</option>
                      {availableBooths.map(b => {
                        const isCurrent = b.id === initialBoothId;
                        const sizeText = b.widthM && b.heightM ? ` — ${b.widthM}×${b.heightM}m` : '';
                        const tierText = b.boothSponsorTier ? ` (${b.boothSponsorTier.replace(/\/s$/, '')})` : '';
                        return (
                          <option key={b.id} value={b.id}>
                            Booth {b.boothNumber}{sizeText}{tierText}{isCurrent ? ' (Current)' : ''}
                          </option>
                        );
                      })}
                    </>
                  )}
                </select>
              </div>
              {hasFloorPlan && availableBooths.length > 0 && (
                <small style={{ display: 'block', marginTop: '5px', color: '#666', fontSize: '0.75rem' }}>
                  Only available booths are shown; selecting one assigns it on the floor plan automatically.
                </small>
              )}
            </div>
          </div>

          {formData.sponsorType === 'Others (Please specify)' && (
            <div className="form-group">
              <label>Specify Sponsor Type *</label>
              <input
                required
                value={formData.otherSponsorType}
                onChange={e => setFormData(prev => ({ ...prev, otherSponsorType: e.target.value }))}
                placeholder="e.g., Media Partner"
              />
            </div>
          )}

          <div className="exhibitor-form-row">
            <div className="form-group">
              <label>Logo (1:1 recommended) *</label>
              <div
                className="file-input-wrapper"
                onPaste={e => handlePaste(e, 'logo')}
                tabIndex={0}
              >
                <label className="file-upload-trigger">
                  <Upload size={18} style={{ marginBottom: '5px' }} />
                  <span style={{ display: 'block', fontSize: '0.8rem' }}>
                    {processingField === 'logo' ? 'Processing Logo...' : 'Click to Upload or Focus & Paste (Ctrl+V)'}
                  </span>
                  <input type="file" accept="image/*" onChange={e => handleFileUpload(e, 'logo')} hidden />
                </label>
                {formData.logo && (
                  <div className="preview-img-wrapper">
                    <img src={formData.logo} className="preview-img" alt="Logo preview" />
                    <button
                      type="button"
                      className="preview-remove-btn"
                      onClick={() => setFormData(prev => ({ ...prev, logo: '' }))}
                      title="Remove logo"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="form-group">
              <label>Cover Image (Optional)</label>
              <div
                className="file-input-wrapper"
                onPaste={e => handlePaste(e, 'image')}
                tabIndex={0}
              >
                <label className="file-upload-trigger">
                  <Upload size={18} style={{ marginBottom: '5px' }} />
                  <span style={{ display: 'block', fontSize: '0.8rem' }}>
                    {processingField === 'image' ? 'Processing Cover...' : 'Click to Upload or Focus & Paste (Ctrl+V)'}
                  </span>
                  <input type="file" accept="image/*" onChange={e => handleFileUpload(e, 'image')} hidden />
                </label>
                {formData.image && (
                  <div className="preview-img-wrapper">
                    <img src={formData.image} className="preview-img" alt="Cover preview" />
                    <button
                      type="button"
                      className="preview-remove-btn"
                      onClick={() => setFormData(prev => ({ ...prev, image: '' }))}
                      title="Remove cover image"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="exhibitor-form-row">
            <div className="form-group">
              <label>Country</label>
              <div style={{ position: 'relative' }}>
                <MapPin size={16} style={{ position: 'absolute', left: '10px', top: '14px', color: '#888', zIndex: 1, pointerEvents: 'none' }} />
                <select
                  style={{ paddingLeft: '35px' }}
                  value={formData.country}
                  onChange={e => setFormData(prev => ({ ...prev, country: e.target.value }))}
                >
                  <option value="">Select Country</option>
                  {countryOptions.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>Website URL</label>
              <div style={{ position: 'relative' }}>
                <Globe size={16} style={{ position: 'absolute', left: '10px', top: '14px', color: '#888', pointerEvents: 'none' }} />
                <input
                  style={{ paddingLeft: '35px' }}
                  type="text"
                  inputMode="url"
                  value={formData.website}
                  onChange={e => setFormData(prev => ({ ...prev, website: e.target.value }))}
                  onBlur={e => {
                    if (e.target.value.trim()) {
                      setFormData(prev => ({ ...prev, website: normalizeWebsiteUrl(e.target.value) }));
                    }
                  }}
                  placeholder="https://..."
                />
              </div>
            </div>
          </div>

          <div className="form-group">
            <label>Promotional Video URL (YouTube or Google Drive Preview)</label>
            <div style={{ position: 'relative' }}>
              <Video size={16} style={{ position: 'absolute', left: '10px', top: '14px', color: '#888', pointerEvents: 'none' }} />
              <input
                style={{ paddingLeft: '35px' }}
                type="url"
                value={formData.videoUrl}
                onChange={e => setFormData(prev => ({ ...prev, videoUrl: e.target.value }))}
                placeholder="Paste YouTube or Google Drive share link..."
              />
            </div>
            <small style={{ display: 'block', marginTop: '5px', color: '#666', fontSize: '0.75rem' }}>
              For Google Drive, ensure the file is shared as "Anyone with the link".
            </small>
          </div>

          <div className="form-group">
            <label>Description</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Short bio or company profile..."
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
            {exhibitor && (
              <button
                type="button"
                className="btn-delete"
                onClick={handleDelete}
                style={{ background: '#fef2f2', color: '#ef4444', border: '1px solid #fee2e2', padding: '12px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                disabled={isSubmitting || Boolean(processingField)}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="submit"
              className="btn-visit-site"
              style={{ flex: 1, border: 'none', cursor: 'pointer' }}
              disabled={isSubmitting || Boolean(processingField)}
            >
              {isSubmitting ? 'Saving...' : processingField ? 'Processing Image...' : (exhibitor ? 'Update Exhibitor' : 'Add Exhibitor')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
