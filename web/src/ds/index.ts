/* Design system do Sentinel MDM: ponto único de importação dos componentes. */
export { Icon, ICON_NAMES, PROVISIONAL_ICON_NAMES, type IconName } from "./icons/Icon";
export { Logo, BrandSymbol, Loader } from "./brand/Brand";
export { Button, ButtonLink, type ButtonVariant, type ButtonSize } from "./components/Button";
export { Field, Input, SearchInput, Select, Textarea } from "./components/Field";
export { DatePicker, TimeSelect } from "./components/DatePicker";
export { Checkbox, Radio, ChoiceGroup, Switch, Segmented, Slider, type SegmentedOption } from "./components/Controls";
export { Tabs, TabList, Tab, TabPanel, Chips, Chip, ClearFilters } from "./components/Navigation";
export { Badge, StatusIndicator, SeverityBars, ProgressBar, Avatar, initials, type Tone, type Presence } from "./components/Indicators";
export { Table, Th, Tr, Td, RowLink, Pagination, type Density, type SortDir } from "./components/Table";
export { Skeleton, TableSkeleton, EmptyState, ErrorState, OfflineBanner } from "./components/States";
export { Card, KpiCard, DetailSection, DetailRow } from "./components/Card";
export { ScrollFade } from "./components/ScrollFade";
export { SwapText } from "./components/SwapText";
export {
  Menu, MenuItem, MenuLink, MenuRadioGroup, MenuSeparator, MenuLabel,
  Popover, Tooltip, TooltipProvider, Modal, ConfirmDialog, Drawer, BottomSheet, SheetItem,
} from "./components/Overlay";
export { ToastProvider, useToast, type ToastInput, type ToastTone, type ToastAction } from "./components/Toast";
export { PageHeader } from "./components/PageHeader";
export { WifiGlyph, CellGlyph, BatteryGlyph, KioskGlyph, SignalReading, BatteryReading, wifiBand, BATTERY_LOW, type WifiBand } from "./components/DeviceGlyphs";
export { useInputModality } from "./hooks/useInputModality";
