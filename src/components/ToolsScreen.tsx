import React, { useState } from 'react';
import {
  Menu,
  FileText,
  Layers,
  Scissors,
  FileEdit,
  UserCheck,
  Receipt,
  CheckSquare,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Coins,
  Palette,
  Upload,
  Loader2,
  ArrowLeft,
  Music,
  Lock
} from 'lucide-react';
import type {
  UserProfile,
  AppTab,
  StudioMediaType,
  DevisFacturesAccessState,
  MesDocumentEditRequest,
  MesDocumentRecord
} from '../types';
import type { ImageCreationMode, ImageQualityTier } from './studio/studioUtils';
import { PdfMergeTool } from './PdfMergeTool';
import { PdfSplitTool } from './PdfSplitTool';

const ChatExtractionView = React.lazy(() =>
  import('./Chat').then((m) => ({ default: m.Chat }))
);
const CvGeneratorTool = React.lazy(() =>
  import('./CvGeneratorTool').then((m) => ({ default: m.CvGeneratorTool }))
);
const LetterGeneratorTool = React.lazy(() =>
  import('./LetterGeneratorTool').then((m) => ({ default: m.LetterGeneratorTool }))
);
const InvoiceGeneratorTool = React.lazy(() =>
  import('./InvoiceGeneratorTool').then((m) => ({ default: m.InvoiceGeneratorTool }))
);
const FormGeneratorTool = React.lazy(() =>
  import('./FormGeneratorTool').then((m) => ({ default: m.FormGeneratorTool }))
);
const MesModelesTool = React.lazy(() =>
  import('./MesModelesTool').then((m) => ({ default: m.MesModelesTool }))
);
const MesSonsTool = React.lazy(() =>
  import('./MesSonsTool').then((m) => ({ default: m.MesSonsTool }))
);
import { BottomNav } from './BottomNav';
import { VisoraxLogo } from './VisoraxLogo';

export type ToolsScreenToolId =
  | 'hub'
  | 'extraire'
  | 'merge'
  | 'split'
  | 'cv'
  | 'lettre'
  | 'invoice'
  | 'form'
  | 'modeles'
  | 'sons';

interface ToolsScreenProps {
  user: UserProfile;
  credits: number | null;
  creditsError?: boolean;
  isCloudReady?: boolean;
  embedded?: boolean;
  onGoToChat?: () => void;
  onGoToHistory: () => void;
  onOpenMenu?: () => void;
  onTabChange?: (tab: AppTab) => void;
  onOpenRecharge?: () => void;
  onCreditsChange?: (credits: number | null) => void;
  onRefreshCredits?: () => void;
  onSignOut?: () => void;
  onDocumentConverted?: () => void;
  onOpenHelpModal?: () => void;
  onOpenStudioType?: (
    tab: StudioMediaType,
    opts?: {
      imageMode?: ImageCreationMode;
      imagePhotoUrl?: string;
      imagePrompt?: string;
      imageFormat?: string;
      imageQuality?: ImageQualityTier;
    }
  ) => void;
  pendingHelpFile?: { token: number; file: File } | null;
  onConsumePendingHelpFile?: () => void;
  toolsRequest?: {
    token: number;
    tool: ToolsScreenToolId;
    invoiceDocType?: 'devis' | 'facture';
  } | null;
  onConsumeToolsRequest?: () => void;
  initialTool?: ToolsScreenToolId;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
  onOpenPack1000F?: () => void;
  editMesDocumentRequest?: MesDocumentEditRequest | null;
  onConsumeEditMesDocumentRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

export const ToolsScreen: React.FC<ToolsScreenProps> = ({
  user,
  credits,
  creditsError = false,
  isCloudReady = true,
  embedded = false,
  onGoToChat,
  onGoToHistory,
  onOpenMenu,
  onTabChange,
  onOpenRecharge = () => {},
  onCreditsChange = () => {},
  onRefreshCredits,
  onSignOut = () => {},
  onDocumentConverted,
  onOpenHelpModal,
  onOpenStudioType,
  pendingHelpFile,
  onConsumePendingHelpFile,
  toolsRequest,
  onConsumeToolsRequest,
  initialTool = 'hub',
  devisAccessState,
  onRefreshDevisAccess,
  onOpenPack1000F,
  editMesDocumentRequest,
  onConsumeEditMesDocumentRequest,
  onMesDocumentSaved
}) => {
  const [currentTool, setCurrentTool] = useState<ToolsScreenToolId>(initialTool);
  const [modelesFilter, setModelesFilter] = useState<'all' | 'affiche'>('all');
  const [modelesAction, setModelesAction] = useState<'list' | 'add_affiche'>('list');
  const [invoiceDocTypeRequest, setInvoiceDocTypeRequest] = useState<{
    token: number;
    docType: 'devis' | 'facture';
  } | null>(null);

  const consumedToolsRequestRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (toolsRequest && toolsRequest.token !== consumedToolsRequestRef.current) {
      consumedToolsRequestRef.current = toolsRequest.token;
      setCurrentTool(toolsRequest.tool);
      if (toolsRequest.tool === 'invoice' && toolsRequest.invoiceDocType) {
        setInvoiceDocTypeRequest({
          token: toolsRequest.token,
          docType: toolsRequest.invoiceDocType
        });
      }
      onConsumeToolsRequest?.();
    }
  }, [toolsRequest?.token]);

  const routedEditTokenRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (
      editMesDocumentRequest &&
      editMesDocumentRequest.token !== routedEditTokenRef.current
    ) {
      routedEditTokenRef.current = editMesDocumentRequest.token;
      const rec = editMesDocumentRequest.record;
      const contenu = rec?.contenu && typeof rec.contenu === 'object' ? rec.contenu : null;
      const hasModele = Boolean(
        rec?.modele_id || contenu?.modele_id || contenu?.modeleSnapshot
      );

      if (hasModele || rec?.type === 'autre') {
        setModelesFilter('all');
        setModelesAction('list');
        setCurrentTool('modeles');
      } else if (rec?.type === 'cv') {
        setCurrentTool('cv');
      } else if (rec?.type === 'lettre') {
        setCurrentTool('lettre');
      } else if (rec?.type === 'devis' || rec?.type === 'facture') {
        setCurrentTool('invoice');
      } else if (rec?.type === 'formulaire') {
        setCurrentTool('form');
      }
    }
  }, [editMesDocumentRequest?.token, editMesDocumentRequest?.record]);

  React.useEffect(() => {
    if (pendingHelpFile) {
      setCurrentTool('extraire');
    }
  }, [pendingHelpFile?.token]);

  const fallbackSpinner = (
    <div className="flex-1 min-h-0 flex items-center justify-center p-8 bg-[var(--fond)]">
      <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
    </div>
  );

  const renderMobileFooter = () => {
    if (embedded) return null;
    return (
      <footer className="lg:hidden shrink-0 bg-[var(--fond-2)] border-t border-[var(--bord)] z-30 px-2 py-1 select-none">
        <div className="max-w-[640px] mx-auto w-full">
          <BottomNav
            activeTab="tools"
            onTabChange={(tab) => {
              if (tab === 'transcription') onTabChange?.('transcription');
              else if (tab === 'history') onGoToHistory();
              else if (tab === 'studio') onTabChange?.('studio');
              else if (currentTool !== 'hub') setCurrentTool('hub');
              else if (onTabChange) onTabChange(tab);
            }}
          />
        </div>
      </footer>
    );
  };

  if (currentTool === 'extraire') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full min-w-0 overflow-hidden bg-[var(--fond)] text-[var(--texte)]">
        <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 select-none">
          <button
            type="button"
            onClick={() => setCurrentTool('hub')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-[var(--texte)] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Outils</span>
          </button>
          <div className="min-w-0 text-right">
            <h2 className="font-title text-sm font-bold text-[var(--texte)] truncate">
              Extraire un document
            </h2>
            <p className="text-[11px] text-[var(--texte-doux)] truncate">
              PDF ou photo → Word (.docx), PDF ou image
            </p>
          </div>
        </div>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <React.Suspense fallback={fallbackSpinner}>
            <ChatExtractionView
              embedded={true}
              user={user}
              onSignOut={onSignOut}
              isCloudReady={isCloudReady}
              onDocumentConverted={onDocumentConverted}
              onGoToHistory={onGoToHistory}
              activeTab="tools"
              onTabChange={onTabChange}
              onOpenMenu={onOpenMenu}
              credits={credits}
              creditsError={creditsError}
              onRefreshCredits={onRefreshCredits}
              onCreditsChange={onCreditsChange}
              onOpenHelpModal={onOpenHelpModal}
              onOpenStudioType={onOpenStudioType}
              onOpenRecharge={onOpenRecharge}
              pendingHelpFile={pendingHelpFile}
              onConsumePendingHelpFile={onConsumePendingHelpFile}
            />
          </React.Suspense>
        </div>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'modeles') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full min-w-0 box-border overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <MesModelesTool
            user={user}
            credits={credits}
            initialFilter={modelesFilter}
            initialAction={modelesAction}
            onBack={() => {
              setModelesFilter('all');
              setModelesAction('list');
              setCurrentTool('hub');
            }}
            onOpenRecharge={onOpenRecharge}
            onOpenPack1000F={onOpenPack1000F}
            devisAccessState={devisAccessState}
            onRefreshDevisAccess={onRefreshDevisAccess}
            onCreditsChange={onCreditsChange}
            onRefreshCredits={onRefreshCredits}
            editRequest={editMesDocumentRequest}
            onConsumeEditRequest={onConsumeEditMesDocumentRequest}
            onMesDocumentSaved={onMesDocumentSaved}
          />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'form') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <FormGeneratorTool
            user={user}
            credits={credits}
            onBack={() => setCurrentTool('hub')}
            onOpenRecharge={onOpenRecharge}
            onCreditsChange={onCreditsChange}
            editRequest={editMesDocumentRequest}
            onConsumeEditRequest={onConsumeEditMesDocumentRequest}
            onMesDocumentSaved={onMesDocumentSaved}
          />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'invoice') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <InvoiceGeneratorTool
            user={user}
            credits={credits}
            onBack={() => setCurrentTool('hub')}
            onOpenRecharge={onOpenRecharge}
            onOpenPack1000F={onOpenPack1000F}
            devisAccessState={devisAccessState}
            onRefreshDevisAccess={onRefreshDevisAccess}
            onCreditsChange={onCreditsChange}
            requestedDocType={invoiceDocTypeRequest}
            onConsumeRequestedDocType={() => setInvoiceDocTypeRequest(null)}
            editRequest={editMesDocumentRequest}
            onConsumeEditRequest={onConsumeEditMesDocumentRequest}
            onMesDocumentSaved={onMesDocumentSaved}
          />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'cv') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <CvGeneratorTool
            user={user}
            credits={credits}
            onBack={() => setCurrentTool('hub')}
            onOpenRecharge={onOpenRecharge}
            onCreditsChange={onCreditsChange}
            editRequest={editMesDocumentRequest}
            onConsumeEditRequest={onConsumeEditMesDocumentRequest}
            onMesDocumentSaved={onMesDocumentSaved}
          />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'lettre') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <LetterGeneratorTool
            user={user}
            credits={credits}
            onBack={() => setCurrentTool('hub')}
            onOpenRecharge={onOpenRecharge}
            onCreditsChange={onCreditsChange}
            editRequest={editMesDocumentRequest}
            onConsumeEditRequest={onConsumeEditMesDocumentRequest}
            onMesDocumentSaved={onMesDocumentSaved}
          />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'merge') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <PdfMergeTool onBack={() => setCurrentTool('hub')} />
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'split') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <PdfSplitTool onBack={() => setCurrentTool('hub')} />
        {renderMobileFooter()}
      </div>
    );
  }

  if (currentTool === 'sons') {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full min-w-0 overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
        <React.Suspense fallback={fallbackSpinner}>
          <MesSonsTool user={user} onBack={() => setCurrentTool('hub')} />
        </React.Suspense>
        {renderMobileFooter()}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
      {/* Top Header (uniquement si non intégré dans le shell unifié) */}
      {!embedded && (
        <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between z-30 select-none">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden p-2 -ml-1 text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] rounded-xl transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Ouvrir le menu"
                title="Menu principal"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <VisoraxLogo variant="ligne" size={32} />
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 shrink-0">
                Outils
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--carte)] border border-[var(--bord)] text-[11px] font-semibold text-[var(--texte)]">
              <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
              <span>{credits ?? 0}</span>
            </div>
          </div>
        </header>
      )}

      {/* Corps déroulant du Hub d'Outils */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 sm:p-6 max-w-4xl mx-auto w-full space-y-5">
        {/* En-tête de section */}
        <div>
          <h2 className="font-title text-lg sm:text-xl font-bold text-[var(--texte)] leading-tight">
            Outils
          </h2>
          <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1">
            Fusion et séparation : gratuites, tes fichiers restent sur ton appareil.
          </p>
        </div>

        {/* Grille de cartes */}
        <div className="grid grid-cols-1 min-[520px]:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {/* 1. Extraire un document (PREMIÈRE carte) */}
          <button
            type="button"
            onClick={() => {
              if (onGoToChat && embedded === false) {
                setCurrentTool('extraire');
              } else {
                setCurrentTool('extraire');
              }
            }}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--accent)]/45 hover:border-[var(--accent)] text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/35 flex items-center justify-center group-hover:bg-[var(--accent)] group-hover:text-white transition">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center gap-1">
                  <Coins className="w-3 h-3 text-[var(--alerte)]" />
                  <span>1 crédit / page</span>
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Extraire un document
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Transforme un PDF ou une photo en document Word (.docx), PDF ou image fidèle.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#93c5fd]">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* Créer une affiche */}
          <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-fuchsia-500/40 hover:border-fuchsia-400/70 text-left transition flex flex-col justify-between group min-h-[170px] min-[520px]:col-span-2 md:col-span-1">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="w-10 h-10 rounded-xl bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Palette className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 uppercase tracking-wide">
                  Affiche A4
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Créer une affiche
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed">
                Importe une affiche qui te plaît : l'IA reproduit sa mise en page pour tes promos, événements ou annonces.
              </p>
            </div>
            <div className="mt-3.5 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => {
                  setModelesFilter('affiche');
                  setModelesAction('add_affiche');
                  setCurrentTool('modeles');
                }}
                className="flex-1 py-2.5 px-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 min-h-[44px]"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Importer un modèle d'affiche</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setModelesFilter('affiche');
                  setModelesAction('list');
                  setCurrentTool('modeles');
                }}
                className="py-2.5 px-3 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 min-h-[44px]"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Mes affiches</span>
              </button>
            </div>
          </div>

          {/* 0 bis. Mes modèles personnalisés (Sur mesure) */}
          <button
            type="button"
            onClick={() => {
              setModelesFilter('all');
              setModelesAction('list');
              setCurrentTool('modeles');
            }}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-purple-500/35 hover:border-purple-400/70 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Layers className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 uppercase tracking-wide">
                  Sur mesure
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Mes modèles
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Envoie ta photo ou capture : l'IA reproduit ton gabarit pour créer tes documents.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-purple-300">
              <span>Ouvrir tous mes modèles</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 1. Fusionner des PDF */}
          <button
            type="button"
            onClick={() => setCurrentTool('merge')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-[var(--accent)]/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center justify-center mb-3 group-hover:bg-[var(--accent)] group-hover:text-white transition">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Fusionner des PDF
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Combine plusieurs PDF et images en un seul fichier.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#93c5fd]">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 2. Séparer un PDF */}
          <button
            type="button"
            onClick={() => setCurrentTool('split')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-[var(--ok)]/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 flex items-center justify-center mb-3 group-hover:bg-[var(--ok)] group-hover:text-[#04241a] transition">
                <Scissors className="w-5 h-5" />
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Séparer un PDF
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Extrais des pages ou découpe ton PDF en plusieurs fichiers.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--ok)]">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* Créer un CV (2 crédits) */}
          <button
            type="button"
            onClick={() => setCurrentTool('cv')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-[var(--accent)]/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center justify-center group-hover:bg-[var(--accent)] group-hover:text-white transition">
                  <UserCheck className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center gap-1">
                  <Coins className="w-3 h-3 text-[var(--alerte)]" />
                  <span>2 crédits</span>
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Créer un CV
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Modèles professionnels prêts pour les candidatures d'emploi.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#93c5fd]">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 6. Lettre de demande ou d'emploi (1 crédit) */}
          <button
            type="button"
            onClick={() => setCurrentTool('lettre')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-cyan-400/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center justify-center group-hover:bg-cyan-600 group-hover:text-white transition">
                  <FileEdit className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                  <Coins className="w-3 h-3 text-[var(--alerte)]" />
                  <span>1 crédit</span>
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Lettre de demande ou d'emploi
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Rédige des courriers administratifs clairs et conformes.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-cyan-300">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 7. Devis et facture (1 crédit) */}
          {(() => {
            const isDevisLocked =
              devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === false;
            return (
              <button
                type="button"
                onClick={() => setCurrentTool('invoice')}
                title={isDevisLocked ? 'Pack de 1 000 F requis' : 'Devis et facture'}
                className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-[var(--ok)]/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 flex items-center justify-center group-hover:bg-[var(--ok)] group-hover:text-[#04241a] transition">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isDevisLocked && (
                        <span
                          title="Pack de 1 000 F requis"
                          aria-label="Pack de 1 000 F requis"
                          className="w-6 h-6 rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] flex items-center justify-center"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 flex items-center gap-1">
                        <Coins className="w-3 h-3 text-[var(--alerte)]" />
                        <span>1 crédit</span>
                      </span>
                    </div>
                  </div>
                  <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug flex items-center gap-1.5">
                    <span>Devis et facture</span>
                  </h3>
                  <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                    Génère des devis et factures soignés pour tes clients.
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--ok)]">
                  <span>Ouvrir</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })()}

          {/* 8. Générer un formulaire (2 crédits) */}
          <button
            type="button"
            onClick={() => setCurrentTool('form')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] hover:border-[var(--alerte)]/60 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)] flex items-center justify-center group-hover:bg-[var(--alerte)] group-hover:text-[#1f1300] transition">
                  <CheckSquare className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border border-[var(--avertissement-bordure)] flex items-center gap-1">
                  <Coins className="w-3 h-3 text-[var(--alerte)]" />
                  <span>2 crédits</span>
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Générer un formulaire
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Crée des fiches et questionnaires administratifs.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--avertissement-texte)]">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 9. Mes sons (musiques & effets sonores privés) */}
          <button
            type="button"
            onClick={() => setCurrentTool('sons')}
            className="p-4 rounded-[14px] bg-[var(--carte)] border border-indigo-500/35 hover:border-indigo-400/70 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between group min-h-[148px]"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition">
                  <Music className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 uppercase tracking-wide">
                  Gratuit
                </span>
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)] leading-snug">
                Mes sons
              </h3>
              <p className="text-xs text-[var(--texte-doux)] mt-1 leading-relaxed line-clamp-2">
                Importe tes propres musiques et effets sonores pour tes spots publicitaires.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-300">
              <span>Ouvrir</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        </div>

        {/* Note de bas de page rassurante */}
        <div className="p-3.5 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] flex items-center gap-2.5 text-xs text-[var(--texte-doux)]">
          <ShieldCheck className="w-4 h-4 text-[var(--ok)] shrink-0" />
          <span>
            Tous les outils de fusion et séparation s’exécutent à 100 % dans votre navigateur pour une confidentialité absolue.
          </span>
        </div>
      </div>

      {renderMobileFooter()}
    </div>
  );
};
