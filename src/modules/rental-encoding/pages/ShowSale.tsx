import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert, Box, CircularProgress, Typography } from '@mui/material'
import { takeTokenFromUrl } from '../lib/auth'
import PhotoViewer from '../components/PhotoViewer'

const SHOW_SALE_URL = 'https://leuteriorealty.com/api/rental/show-sale'

/** `rental_deposit_slip` is an array of URLs; tolerate a JSON-encoded string or a single URL too. */
function toPhotos(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string' && !!v)
  if (typeof value === 'string' && value.trim()) {
    try {
      return toPhotos(JSON.parse(value))
    } catch {
      return [value.trim()]
    }
  }
  return []
}

/** /show-sale/:sale_id lists the deposit slips of a recorded sale. */
export default function ShowSale() {
  const { sale_id } = useParams()
  const [photos, setPhotos] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [token] = useState(takeTokenFromUrl)

  useEffect(() => {
    const controller = new AbortController()
    if (!token) return
    fetch(`${SHOW_SALE_URL}/${encodeURIComponent(sale_id ?? '')}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    })
      .then((r) => {
        if (r.status === 401) throw new Error('Your session has expired. Open this page from your dashboard link.')
        if (!r.ok) throw new Error(`Request failed (${r.status})`)
        return r.json()
      })
      .then((json) => {
        const sale = json?.data ?? json?.sale ?? json
        setPhotos(toPhotos(sale?.rental_deposit_slip))
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message || 'Could not load the sale.')
      })
    return () => controller.abort()
  }, [sale_id, token])

  return (
    <Box sx={{ maxWidth: 1040, mx: 'auto', px: { xs: 2, md: 3 }, py: 4 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 3 }}>Deposit slips</Typography>
      {!token ? (
        <Alert severity="warning">Please sign in first. Open this page from your dashboard link; it signs you in automatically.</Alert>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : photos === null ? (
        <CircularProgress />
      ) : photos.length === 0 ? (
        <Alert severity="info">No deposit slips were uploaded for this sale.</Alert>
      ) : (
        <PhotoViewer photos={photos} />
      )}
    </Box>
  )
}
