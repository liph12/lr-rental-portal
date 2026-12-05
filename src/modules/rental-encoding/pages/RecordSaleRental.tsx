import { useEffect, useState } from 'react'
import { Alert, Box, CircularProgress, Paper, Typography } from '@mui/material'
import {
  takeTokenFromUrl,
  validateToken,
} from '../lib/auth'

import logo from '../assets/lr-logo.svg'
import rentLogo from '../assets/rentph-logo.webp'
import RentalSaleForm from './RentalSaleForm'
import { encodingClosed, fetchCutoff, longDate, type EncodingClosed } from '../lib/cutoff'

type Status = 'checking' | 'valid' | 'invalid' | 'missing' | 'error'

export default function RecordSaleRental() {
  const [token] = useState<string | null>(takeTokenFromUrl)
  // Encoding is closed for a couple of days after each sales cutoff date.
  const [closed, setClosed] = useState<EncodingClosed | null | undefined>(undefined)
  useEffect(() => {
    if (!token) return
    fetchCutoff(token)
      .then((c) => setClosed(encodingClosed(c)))
      .catch(() => setClosed(null)) // if the cutoff cannot be loaded, encoding stays open
  }, [token])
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
        {status === 'valid' && closed === undefined && <CircularProgress size={28} />}
        {status === 'valid' && token && closed && (
          <Paper variant="outlined" sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>Sale encoding is closed</Typography>
            <Typography color="text.secondary">
              The sales encoding cutoff was {longDate(closed.cutoff)}. Encoding will be back in{' '}
              {closed.daysLeft} day{closed.daysLeft === 1 ? '' : 's'}, on {longDate(closed.reopensOn)}.
            </Typography>
          </Paper>
        )}
        {status === 'valid' && token && closed === null && (
          <RentalSaleForm token={token} />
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
