import { useCallback, useEffect, useState } from 'react'
import { Box, Dialog, IconButton, Typography } from '@mui/material'
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew'
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos'
import CloseIcon from '@mui/icons-material/Close'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'

/** Thumbnail grid for an array of photo URLs; click one to open a full-size viewer with prev/next. */
export default function PhotoViewer({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const count = photos.length

  const step = useCallback(
    (d: number) => setOpen((i) => (i === null ? i : (i + d + count) % count)),
    [count],
  )

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1)
      if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, step])

  const nav = (side: 'left' | 'right') => ({
    position: 'absolute' as const, top: '50%', [side]: 12, transform: 'translateY(-50%)',
    color: '#fff', bgcolor: 'rgba(255,255,255,.15)', '&:hover': { bgcolor: 'rgba(255,255,255,.3)' },
  })

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {photos.map((src, i) => (
          <Box
            key={src + i}
            component="button"
            type="button"
            onClick={() => setOpen(i)}
            sx={{
              p: 0, border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden',
              cursor: 'zoom-in', bgcolor: '#fff', aspectRatio: '3 / 4',
            }}
          >
            <img src={src} alt={`Deposit slip ${i + 1}`} loading="lazy"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </Box>
        ))}
      </Box>

      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        fullScreen
        slotProps={{ paper: { sx: { bgcolor: 'rgba(15,23,42,.96)' } } }}
      >
        {open !== null && (
          <Box sx={{ position: 'relative', height: '100%', display: 'grid', placeItems: 'center', p: { xs: 1, md: 6 } }}>
            <img src={photos[open]} alt={`Deposit slip ${open + 1}`}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            <Typography sx={{ position: 'absolute', top: 16, left: 20, color: '#fff', fontWeight: 600 }}>
              {open + 1} / {count}
            </Typography>
            <Box sx={{ position: 'absolute', top: 8, right: 12, display: 'flex', gap: 1 }}>
              <IconButton component="a" href={photos[open]} target="_blank" rel="noreferrer" sx={{ color: '#fff' }}>
                <OpenInNewIcon />
              </IconButton>
              <IconButton onClick={() => setOpen(null)} sx={{ color: '#fff' }}><CloseIcon /></IconButton>
            </Box>
            {count > 1 && (
              <>
                <IconButton onClick={() => step(-1)} sx={nav('left')}><ArrowBackIosNewIcon /></IconButton>
                <IconButton onClick={() => step(1)} sx={nav('right')}><ArrowForwardIosIcon /></IconButton>
              </>
            )}
          </Box>
        )}
      </Dialog>
    </>
  )
}
