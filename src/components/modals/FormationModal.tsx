import React, { useEffect, useMemo, useState } from 'react';
import { X, Presentation, AlertCircle, Award, Calendar, Users, Coins } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FormationFormat, FormationStatus } from '../../types';
import {
  FORMATION_CATEGORIES,
  FORMATION_FORMATS,
  FORMATION_LEVELS,
  FORMATION_STATUSES,
  generateNextFormationCode,
} from '../../utils/formationUtils';

export const FormationModal: React.FC = () => {
  const {
    isFormationModalOpen,
    setIsFormationModalOpen,
    editingFormation,
    setEditingFormation,
    formations,
    tutors,
    campus,
    addFormation,
    updateFormation,
  } = useApp();

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(FORMATION_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [targetAudience, setTargetAudience] = useState('Élèves, Étudiants & Candidats');
  const [level, setLevel] = useState<string>(FORMATION_LEVELS[0]);
  const [format, setFormat] = useState<FormationFormat>('Présentiel');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [scheduleText, setScheduleText] = useState('');
  const [durationHours, setDurationHours] = useState<number>(20);
  const [fee, setFee] = useState<number>(25000);
  const [registrationFee, setRegistrationFee] = useState<number>(0);
  const [maxCapacity, setMaxCapacity] = useState<number>(25);
  const [instructorMode, setInstructorMode] = useState<'internal' | 'external'>('external');
  const [instructorId, setInstructorId] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [instructorTitle, setInstructorTitle] = useState('');
  const [certificateDelivered, setCertificateDelivered] = useState<boolean>(true);
  const [status, setStatus] = useState<FormationStatus>('Inscriptions ouvertes');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [prerequisites, setPrerequisites] = useState('');
  const [materialsIncluded, setMaterialsIncluded] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const safeTutors = tutors || [];
  const safeFormations = formations || [];

  useEffect(() => {
    if (!isFormationModalOpen) return;

    const today = new Date().toISOString().slice(0, 10);
    if (editingFormation) {
      setCode(editingFormation.code);
      setTitle(editingFormation.title);
      const isPresetCat = (FORMATION_CATEGORIES as readonly string[]).includes(
        editingFormation.category
      );
      setCategory(isPresetCat ? editingFormation.category : '__custom__');
      setCustomCategory(isPresetCat ? '' : editingFormation.category);
      setTargetAudience(editingFormation.targetAudience || 'Tout public');
      setLevel(editingFormation.level || 'Tous niveaux');
      setFormat(editingFormation.format || 'Présentiel');
      setLocation(editingFormation.location || '');
      setStartDate(editingFormation.startDate || today);
      setEndDate(editingFormation.endDate || editingFormation.startDate || today);
      setScheduleText(editingFormation.scheduleText || '');
      setDurationHours(editingFormation.durationHours || 20);
      setFee(editingFormation.fee ?? 0);
      setRegistrationFee(editingFormation.registrationFee ?? 0);
      setMaxCapacity(editingFormation.maxCapacity || 25);
      if (editingFormation.instructorId) {
        setInstructorMode('internal');
        setInstructorId(editingFormation.instructorId);
      } else {
        setInstructorMode('external');
        setInstructorId('');
      }
      setInstructorName(editingFormation.instructorName || '');
      setInstructorTitle(editingFormation.instructorTitle || '');
      setCertificateDelivered(Boolean(editingFormation.certificateDelivered));
      setStatus(editingFormation.status || 'Inscriptions ouvertes');
      setDescription(editingFormation.description || '');
      setObjectives(editingFormation.objectives || '');
      setSyllabus(editingFormation.syllabus || '');
      setPrerequisites(editingFormation.prerequisites || '');
      setMaterialsIncluded(editingFormation.materialsIncluded || '');
      setNotes(editingFormation.notes || '');
    } else {
      setCode(generateNextFormationCode(safeFormations));
      setTitle('');
      setCategory(FORMATION_CATEGORIES[0]);
      setCustomCategory('');
      setTargetAudience('Élèves, Étudiants & Candidats');
      setLevel(FORMATION_LEVELS[0]);
      setFormat('Présentiel');
      setLocation(campus || 'Site Niamey 2000');
      setStartDate(today);
      setEndDate(today);
      setScheduleText('Samedi & Dimanche · 09h00 - 13h00');
      setDurationHours(20);
      setFee(25000);
      setRegistrationFee(0);
      setMaxCapacity(25);
      setInstructorMode(safeTutors.length > 0 ? 'internal' : 'external');
      const firstTutor = safeTutors[0];
      setInstructorId(firstTutor?.id || '');
      setInstructorName(firstTutor?.fullName || '');
      setInstructorTitle(
        firstTutor?.subjects?.length ? `Formateur · ${firstTutor.subjects.slice(0, 2).join(', ')}` : ''
      );
      setCertificateDelivered(true);
      setStatus('Inscriptions ouvertes');
      setDescription('');
      setObjectives('');
      setSyllabus('');
      setPrerequisites('');
      setMaterialsIncluded('');
      setNotes('');
    }
    setError('');
  }, [isFormationModalOpen, editingFormation]);

  // Live uniqueness checks
  const codeConflict = useMemo(() => {
    const clean = code.trim().toLowerCase();
    if (!clean) return null;
    return safeFormations.find(
      (f) => f.id !== editingFormation?.id && f.code.trim().toLowerCase() === clean
    );
  }, [code, safeFormations, editingFormation]);

  const titleConflict = useMemo(() => {
    const clean = title.trim().toLowerCase();
    if (!clean) return null;
    return safeFormations.find(
      (f) => f.id !== editingFormation?.id && f.title.trim().toLowerCase() === clean
    );
  }, [title, safeFormations, editingFormation]);

  const handleClose = () => {
    setIsFormationModalOpen(false);
    setEditingFormation(null);
  };

  if (!isFormationModalOpen) return null;

  const resolvedCategory =
    category === '__custom__' ? customCategory.trim() || 'Atelier Spécialisé' : category;
  const totalUnitPrice = Math.max(0, Number(fee || 0)) + Math.max(0, Number(registrationFee || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!code.trim()) {
      setError('Veuillez renseigner le code unique de la formation.');
      return;
    }
    if (!title.trim()) {
      setError("Veuillez renseigner l'intitulé unique de la formation.");
      return;
    }
    if (codeConflict) {
      setError(`Le code "${code.trim().toUpperCase()}" est déjà utilisé par "${codeConflict.title}".`);
      return;
    }
    if (titleConflict) {
      setError(`Une formation intitulée "${title.trim()}" existe déjà (${titleConflict.code}).`);
      return;
    }
    if (!instructorName.trim()) {
      setError('Veuillez indiquer le nom du formateur principal.');
      return;
    }
    if (endDate < startDate) {
      setError('La date de fin doit être postérieure ou égale à la date de début.');
      return;
    }
    if (durationHours <= 0 || maxCapacity < 1) {
      setError('Le volume horaire et la capacité maximale doivent être supérieurs à zéro.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        category: resolvedCategory,
        targetAudience: targetAudience.trim() || 'Tout public',
        level: level.trim() || 'Tous niveaux',
        format,
        location: location.trim(),
        startDate,
        endDate,
        scheduleText: scheduleText.trim(),
        durationHours: Number(durationHours),
        fee: Math.max(0, Number(fee || 0)),
        registrationFee: Math.max(0, Number(registrationFee || 0)),
        maxCapacity: Math.round(Number(maxCapacity)),
        instructorId: instructorMode === 'internal' && instructorId ? instructorId : undefined,
        instructorName: instructorName.trim(),
        instructorTitle: instructorTitle.trim(),
        certificateDelivered,
        description: description.trim(),
        objectives: objectives.trim(),
        syllabus: syllabus.trim(),
        prerequisites: prerequisites.trim(),
        materialsIncluded: materialsIncluded.trim(),
        status,
        notes: notes.trim(),
      };

      if (editingFormation) {
        await updateFormation(editingFormation.id, payload);
      } else {
        await addFormation(payload);
      }
      handleClose();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'enregistrement de la formation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white">
              <Presentation className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingFormation
                  ? `Modifier la Formation · ${editingFormation.code}`
                  : 'Organiser une Nouvelle Formation Unique'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Définissez son tarif propre, son programme, son formateur, ses dates et sa capacité d&apos;accueil
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-rose-700 dark:text-rose-300 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Identité Unique de la Formation */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Code Unique <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={60}
                placeholder="FORM-2026-001"
                className={`w-full rounded-xl border px-3 py-2 font-mono font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-800 focus:outline-none ${
                  codeConflict
                    ? 'border-rose-500 ring-1 ring-rose-500'
                    : 'border-slate-300 dark:border-slate-700 focus:border-indigo-500'
                }`}
                required
              />
              {codeConflict && (
                <p className="text-[10.5px] text-rose-600 mt-0.5">
                  Code déjà attribué à « {codeConflict.title} »
                </p>
              )}
            </div>

            <div className="sm:col-span-8">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Intitulé Unique de la Formation <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="Ex : Maîtrise Excel & Analyse de Données — Session Juin 2026"
                className={`w-full rounded-xl border px-3 py-2 text-slate-900 dark:text-white bg-white dark:bg-slate-800 focus:outline-none ${
                  titleConflict
                    ? 'border-rose-500 ring-1 ring-rose-500'
                    : 'border-slate-300 dark:border-slate-700 focus:border-indigo-500'
                }`}
                required
              />
              {titleConflict && (
                <p className="text-[10.5px] text-rose-600 mt-0.5">
                  Une formation portant ce nom existe déjà ({titleConflict.code}).
                </p>
              )}
            </div>
          </div>

          {/* Catégorie, Public cible, Niveau, Statut */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                {FORMATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">Autre catégorie...</option>
              </select>
              {category === '__custom__' && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  maxLength={120}
                  placeholder="Préciser la catégorie"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Public Cible
              </label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                maxLength={150}
                placeholder="Ex : Candidats ENAM, Lycéens..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Niveau Requis
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                {FORMATION_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Statut
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FormationStatus)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-semibold text-slate-900 dark:text-white"
              >
                {FORMATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tarification & Capacité */}
          <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Tarification Propre &amp; Capacité d&apos;Accueil
              </span>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                Total / participant : {totalUnitPrice.toLocaleString('fr-FR')} FCFA
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tarif Formation (FCFA) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={fee}
                  onChange={(e) => setFee(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Frais Inscription / Support (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={registrationFee}
                  onChange={(e) => setRegistrationFee(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Places Max <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dates, Horaires, Format, Lieu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date de Début <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-2.5 py-2 text-slate-900 dark:text-white"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date de Fin <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Volume Horaire (h) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                value={durationHours}
                onChange={(e) => setDurationHours(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as FormationFormat)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                {FORMATION_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jours &amp; Horaires des Séances
              </label>
              <input
                type="text"
                value={scheduleText}
                onChange={(e) => setScheduleText(e.target.value)}
                maxLength={150}
                placeholder="Ex : Lun, Mer, Ven · 16h00 - 18h30"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lieu / Salle / Lien Visio
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={200}
                placeholder="Ex : Salle Conférence Niamey 2000 ou Google Meet"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Formateur & Attestation */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Formateur Responsable &amp; Certification
              </span>

              {safeTutors.length > 0 && (
                <div className="inline-flex rounded-lg bg-slate-200/80 dark:bg-slate-700 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setInstructorMode('internal');
                      const first = safeTutors.find((t) => t.id === instructorId) || safeTutors[0];
                      if (first) {
                        setInstructorId(first.id);
                        setInstructorName(first.fullName);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                      instructorMode === 'internal'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Encadreur interne
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInstructorMode('external');
                      setInstructorId('');
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                      instructorMode === 'external'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Intervenant externe
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {instructorMode === 'internal' && safeTutors.length > 0 ? (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Sélectionner l&apos;encadreur <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={instructorId}
                    onChange={(e) => {
                      const t = safeTutors.find((item) => item.id === e.target.value);
                      setInstructorId(e.target.value);
                      if (t) setInstructorName(t.fullName);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    {safeTutors.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.subjects.slice(0, 2).join(', ') || 'Formateur'})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nom du Formateur <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    maxLength={150}
                    placeholder="Ex : M. Ibrahim Moussa"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Titre / Spécialité du Formateur
                </label>
                <input
                  type="text"
                  value={instructorTitle}
                  onChange={(e) => setInstructorTitle(e.target.value)}
                  maxLength={150}
                  placeholder="Ex : Consultant Data / Professeur Agrégé"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={certificateDelivered}
                onChange={(e) => setCertificateDelivered(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <Award className="h-3.5 w-3.5 text-emerald-500" />
              <span>Attestation / Certificat officiel délivré en fin de formation</span>
            </label>
          </div>

          {/* Caractéristiques Pédagogiques & Programme */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Présentation / Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                placeholder="Résumé du positionnement de la formation..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Objectifs Pédagogiques
              </label>
              <textarea
                rows={2}
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                maxLength={1000}
                placeholder="Compétences acquises à l'issue de la formation..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Programme &amp; Modules Détaillés
            </label>
            <textarea
              rows={3}
              value={syllabus}
              onChange={(e) => setSyllabus(e.target.value)}
              maxLength={1500}
              placeholder="Module 1 : ...&#10;Module 2 : ...&#10;Module 3 : Atelier pratique & évaluation"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Prérequis &amp; Matériel
              </label>
              <input
                type="text"
                value={prerequisites}
                onChange={(e) => setPrerequisites(e.target.value)}
                maxLength={500}
                placeholder="Ex : PC portable recommandé"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Supports &amp; Kit Inclus
              </label>
              <input
                type="text"
                value={materialsIncluded}
                onChange={(e) => setMaterialsIncluded(e.target.value)}
                maxLength={500}
                placeholder="Ex : Fascicule PDF, clé USB, pause-café"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Notes Internes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={500}
                placeholder="Remarques organisationnelles..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting || Boolean(codeConflict) || Boolean(titleConflict)}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-5 py-2 font-semibold text-white shadow-sm cursor-pointer"
            >
              {isSubmitting
                ? 'Enregistrement...'
                : editingFormation
                ? 'Mettre à jour la Formation'
                : 'Créer cette Formation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
