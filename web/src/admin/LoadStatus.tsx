type Props = { hasData: boolean; failed: boolean; loading: boolean; retry: () => void }

export default function LoadStatus({ hasData, failed, loading, retry }: Props) {
  if (failed) {
    return (
      <div className="notice" role="alert">
        <p>Could not load this page.</p>
        <button type="button" disabled={loading} onClick={retry}>
          {loading ? 'Loading...' : 'Try again'}
        </button>
      </div>
    )
  }
  return hasData ? null : <p className="notice">Loading...</p>
}
