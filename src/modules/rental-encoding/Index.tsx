import { ThemeProvider } from "@mui/material";
import theme from "./theme";
import RecordSaleRental from "./pages/RecordSaleRental";

// Public route (/lr-rental-encoding). The encoding module keeps its own MUI
// theme, scoped here so the rest of the portal is unaffected.
export default function RentalEncoding() {
  return (
    <ThemeProvider theme={theme}>
      <RecordSaleRental />
    </ThemeProvider>
  );
}
