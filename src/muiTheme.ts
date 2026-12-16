import { createTheme } from '@mui/material/styles';

export const archiveTheme = createTheme({
  palette: {
    primary: { main: '#5b408c' },
    text: {
      primary: '#242135',
      secondary: '#625e75',
    },
    divider: '#e4e0ef',
  },
  typography: {
    fontFamily: "'DM Sans', system-ui, sans-serif",
    button: {
      textTransform: 'none',
      fontWeight: 700,
    },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#faf9fd',
          fontSize: '0.875rem',
        },
        notchedOutline: { borderColor: '#d9d2e7' },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { fontSize: '0.875rem' } },
    },
  },
});
