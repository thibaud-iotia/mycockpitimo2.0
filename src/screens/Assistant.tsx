import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { copyText } from '@/app/actions';
import { useCockpitData, useRepo, useToast } from '@/app/providers';
import { greeting, localAssistant, suggestions, type AssistantContext, type AssistantEngine } from '@/domain/assistant';
import { createLlmAssistant } from '@/domain/assistantLlm';
import { Button, cx } from '@/ui/primitives';

interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isDraft: boolean;
}

/** Online assistant (Claude) when a backend is configured, unless VITE_ASSISTANT_LLM=false. */
const llmEnabled = (mode: string) => mode === 'supabase' && import.meta.env.VITE_ASSISTANT_LLM !== 'false';

export function Assistant({ engine: forced, replyDelayMs = 700 }: { engine?: AssistantEngine; replyDelayMs?: number }) {
  const { c, d } = useCockpitData();
  const repo = useRepo();
  const say = useToast();
  const [params, setParams] = useSearchParams();
  const online = !forced && llmEnabled(repo.mode);
  const engine = useMemo<AssistantEngine>(() => forced ?? (online ? createLlmAssistant((req) => repo.askAssistant(req)) : localAssistant), [forced, online, repo]);
  const ctx: AssistantContext = {
    profile: c.profile,
    lots: c.lots,
    account: c.account,
    analysis: d.analysis,
    callLabel: d.currentCall?.label ?? '',
    fiscalYearLabel: d.fiscalYearLabel,
    alertThreshold: c.prefs.alertThreshold,
    coproReference: c.copro.reference,
    address: c.copro.address,
  };
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    { id: 'hello', role: 'assistant', content: greeting(ctx), isDraft: false },
    ...c.chat.map((m) => ({ id: m.id, role: m.role, content: m.content, isDraft: m.isDraft })),
  ]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const initialAsked = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || typing) return;
    setMsgs((m) => [...m, { id: 'u' + Date.now(), role: 'user', content: question, isDraft: false }]);
    setDraft('');
    setTyping(true);
    // Previous turns (the greeting excluded) give the online assistant the thread of the conversation.
    const history = msgs.filter((m) => m.id !== 'hello').map((m) => ({ role: m.role, content: m.content }));
    const [reply] = await Promise.all([engine(question, ctx, history), new Promise((r) => setTimeout(r, online ? 0 : replyDelayMs))]);
    if (!alive.current) return;
    setTyping(false);
    setMsgs((m) => [...m, { id: 'a' + Date.now(), role: 'assistant', content: reply.content, isDraft: reply.isDraft }]);
    repo
      .appendChat([
        { role: 'user', content: question, isDraft: false },
        { role: 'assistant', content: reply.content, isDraft: reply.isDraft },
      ])
      .catch(() => say("Message non sauvegardé (hors ligne ?)"));
  };

  // Question passed from another screen (?q=...): ask it once.
  useEffect(() => {
    const q = params.get('q');
    if (q && !initialAsked.current) {
      initialAsked.current = true;
      setParams({}, { replace: true });
      void ask(q);
    }
    // Mount only: the question is asked once, later param changes are ours.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [msgs, typing]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void ask(draft);
  };

  const copy = async (text: string, sent: boolean) => {
    await copyText(text);
    say(sent ? 'Message copié : collez-le dans votre e-mail au syndic' : 'Message copié');
  };

  return (
    <div className="stack-14">
      <div className="card chat" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={cx('chat__row', m.role === 'user' && 'chat__row--me')}>
            <div className={cx('bubble', m.role === 'user' ? 'bubble--me' : 'bubble--bot')} data-testid={m.role === 'user' ? 'msg-user' : 'msg-bot'}>
              {m.content}
              {m.isDraft && (
                <div className="row-8 bubble__actions">
                  <Button size="sm" onClick={() => copy(m.content, false)}>
                    Copier
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => copy(m.content, true)}>
                    Envoyer au syndic
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
        {typing && <div className="muted-xs">L'assistant écrit…</div>}
        <div ref={endRef} />
      </div>
      <div className="pills">
        {suggestions(d.analysis).map((s) => (
          <button key={s} type="button" className="pill pill--md pill--suggest" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      {online && (
        <p className="muted-xs" data-testid="assistant-privacy">
          Réponses rédigées par Claude (Anthropic) à partir de vos montants et clés de répartition. Vos nom, adresse et références ne sont pas
          transmis.
        </p>
      )}
      <div className="row-8">
        <input className="input input--lg grow" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder="Posez une question sur vos charges" aria-label="Votre question" />
        <Button style={{ height: 48 }} onClick={() => ask(draft)}>
          Envoyer
        </Button>
      </div>
    </div>
  );
}
