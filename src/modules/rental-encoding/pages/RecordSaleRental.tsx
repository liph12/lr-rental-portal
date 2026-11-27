import { useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, TextField, Typography } from '@mui/material'
import {
  clearAuthToken,
  getAuthToken,
  setAuthToken,
  validateToken,
} from '../lib/auth'
import logo from '../assets/lr-logo.svg'
import rentLogo from '../assets/rentph-logo.webp'
import RentalSaleForm from './RentalSaleForm'

type Status = 'checking' | 'valid' | 'invalid' | 'missing' | 'error'

export default function RecordSaleRental() {
  const [token, setToken] = useState<string | null>(getAuthToken)
  const [input, setInput] = useState('')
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

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setAuthToken(input)
    setStatus('checking')
    setToken(input.trim())
    setInput('')
  }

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
            <Box component="form" onSubmit={save} sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>Enter your auth token</Typography>
              {status === 'invalid' && <Alert severity="error">Token is invalid. Enter a new one.</Alert>}
              <TextField
                fullWidth
                autoComplete="off"
                label="authToken"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <Button type="submit" variant="contained">Save</Button>
            </Box>
          </Paper>
        )}
      </Box>
    </Box>
  )
}
