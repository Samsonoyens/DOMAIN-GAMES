import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import type { CommunityPost, Game, UserPublic } from '../types/store';

interface CommunityViewProps {
  games: Game[];
  user: UserPublic | null;
  authToken: string | null;
  onOpenAuth: () => void;
  onSelectGame: (gameId: string) => void;
}

export function CommunityView({
  games,
  user,
  authToken,
  onOpenAuth,
  onSelectGame,
}: CommunityViewProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [gameId, setGameId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/community')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.posts)) setPosts(data.posts);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/community', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ gameId: gameId || null, title, body }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not publish discussion.');
      } else if (data.post) {
        setPosts((prev) => [data.post, ...prev]);
        setTitle('');
        setBody('');
        setGameId('');
      }
    } catch {
      setError('Network error posting discussion.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Gaming Community</h1>
        <p className="text-sm text-slate-400 mt-1">
          Discuss releases, share platform recommendations, and coordinate co-op sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-white">Start a Discussion</h2>
          {!user && (
            <p className="text-xs text-slate-400">
              Sign in to share recommendations or questions with the community.
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="comm-game" className="text-xs font-medium text-slate-300">
              Related Game (Optional)
            </label>
            <select
              id="comm-game"
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-slate-200 cursor-pointer"
            >
              <option value="">General Store & Platform Discussion</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-title" className="text-xs font-medium text-slate-300">
              Topic Title
            </label>
            <input
              id="comm-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Best wheel settings for Apex Veloce GT"
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-body" className="text-xs font-medium text-slate-300">
              Message
            </label>
            <textarea
              id="comm-body"
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share tips, hardware impressions, or recommendations..."
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            {user ? (submitting ? 'Posting...' : 'Publish Discussion') : 'Sign In to Post'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <p className="text-sm text-slate-400">Loading community discussions...</p>
          ) : posts.length === 0 ? (
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-10 text-center space-y-2">
              <MessageSquare className="w-6 h-6 text-slate-500 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-white">No community discussions yet</p>
              <p className="text-xs text-slate-400">
                Start the first thread to recommend a title or share gameplay tips.
              </p>
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    <strong className="text-white">{post.userName}</strong>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{post.createdAt.slice(0, 10)}</span>
                  </span>
                  {post.gameId && post.gameTitle && (
                    <button
                      type="button"
                      onClick={() => onSelectGame(post.gameId!)}
                      className="text-violet-300 hover:text-white underline cursor-pointer"
                    >
                      {post.gameTitle}
                    </button>
                  )}
                </div>
                <h3 className="text-base font-semibold text-white">{post.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{post.body}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
