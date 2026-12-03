import { useEffect, useMemo, useRef } from 'react'
import { Box, Button, IconButton, Typography } from '@mui/material'
import AttachFileIcon from '@mui/icons-material/AttachFile'
import CloseIcon from '@mui/icons-material/Close'

/** File chooser with previews (images) and a remove button per file. */
export default function FilePicker({
  label, hint, files, onChange, multiple = false, error,
}: {
  label: string
  hint?: string
  files: File[]
  onChange: (files: File[]) => void
  multiple?: boolean
  error?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const previews = useMemo(
    () => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')),
    [files],
  )
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews])

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography sx={{ fontWeight: 700, fontSize: 18 }}>
        {label}<Box component="span" sx={{ color: '#f28b30' }}> *</Box>
      </Typography>
      {hint && <Typography variant="body2" color="text.secondary">{hint}</Typography>}
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept="image/*,application/pdf"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? [])
          onChange(multiple ? [...files, ...picked] : picked.slice(0, 1))
          e.target.value = ''
        }}
      />
      <Box sx={{
        border: '2px dashed', borderColor: error ? '#f28b30' : '#c3cad6', borderRadius: 3,
        bgcolor: error ? '#fff1e2' : '#f5f6f9', p: 2.5, display: 'grid', gap: 2, justifyItems: 'start',
      }}>
        <Button variant="outlined" startIcon={<AttachFileIcon />} onClick={() => input.current?.click()}>
          {multiple ? 'Add file(s)' : files.length ? 'Replace file' : 'Choose file'}
        </Button>
        {files.map((f, i) => (
          <Box key={`${f.name}-${i}`} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%' }}>
            {previews[i] ? (
              <img src={previews[i]} alt={f.name} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />
            ) : (
              <Box sx={{ width: 64, height: 64, borderRadius: 2, bgcolor: '#e1e4ea', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700 }}>
                PDF
              </Box>
            )}
            <Typography sx={{ flex: 1, minWidth: 0, wordBreak: 'break-all', fontSize: 14 }}>{f.name}</Typography>
            <IconButton aria-label="Remove" onClick={() => onChange(files.filter((_, j) => j !== i))}>
              <CloseIcon />
            </IconButton>
          </Box>
        ))}
      </Box>
      {error && <Typography sx={{ color: '#c2610a', fontSize: 13 }}>{error}</Typography>}
    </Box>
  )
}
