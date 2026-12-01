import { useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, Typography } from '@mui/material'
import {
  clearAuthToken,
  getAuthToken,
  setAuthToken,
  validateToken,
} from '../lib/auth'

/**
 * The dashboard opens this page as /record-sale/rental?auth=BEARER_TOKEN. The token is stored in
 * localStorage and removed from the address bar straight away (so it stays out of history and
 * screenshots). Without `auth` the stored token is used.
 */
function takeTokenFromUrl(): string | null {
  const url = new URL(window.location.href)
  const auth = url.searchParams.get('auth')?.trim()
  if (auth) {
    setAuthToken(auth)
    url.searchParams.delete('auth')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  return getAuthToken()
}
import logo from '../assets/lr-logo.svg'
import rentLogo from '../assets/rentph-logo.webp'
import RentalSaleForm from './RentalSaleForm'

type Status = 'checking' | 'valid' | 'invalid' | 'missing' | 'error'

export default function RecordSaleRental() {
  const [token, setToken] = useState<string | null>(takeTokenFromUrl)
  const [status, setStatus] = useState<Status>(token ? 'checking' : 'missing')

  useEffect(() => {
    if (!token) return
    let cancelled = false
    validateToken(token)
      .then((ok) => !cancelled && setStatus(ok ? 'valid' : 'invalid'))
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [token])

  function logout() {
    clearAuthToken()
    setToken(null)
    setStatus('missing')
  }

  return (
    <Box sx={{ minHeight: '100vh' }}>
      <Box
        component="header"
        sx={{ bgcolor: '#fff', borderBottom: '1px solid', borderColor: 'divider', position: 'sticky', top: 0, zIndex: 10 }}
      >
        <Box sx={{
          maxWidth: 1040, mx: 'auto', px: { xs: 2, md: 3 }, py: 1.5,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <img src={logo} alt="Leuterio Realty" style={{ height: 44 }} />
          <img src={rentLogo} alt="Rent.ph" style={{ height: 36 }} />
        </Box>
      </Box>
      <Box component="main" sx={{ maxWidth: 1040, mx: 'auto', px: { xs: 2, md: 3 }, pt: 4, pb: 12 }}>
        {status === 'checking' && <CircularProgress size={28} />}
        {status === 'error' && <Alert severity="error">Could not reach the authentication API.</Alert>}
        {status === 'valid' && token && (
          <>
            <RentalSaleForm token={token} />
            <Box sx={{ textAlign: 'center', mt: 3 }}>
              <Button size="small" color="inherit" onClick={logout} sx={{ color: 'text.secondary' }}>
                Clear token
              </Button>
            </Box>
          </>
        )}
        {(status === 'missing' || status === 'invalid') && (
          <Paper variant="outlined" sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
              {status === 'invalid' ? 'Your session has expired' : 'Please sign in first'}
            </Typography>
            <Typography color="text.secondary">
              Open this page from your dashboard link; it signs you in automatically.
            </Typography>
          </Paper>
        )}
      </Box>
    </Box>
  )
}
