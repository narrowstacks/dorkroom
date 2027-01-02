# Recorded scan for the Scan page demo

`opticfilm-8200i-600dpi.bin` is a USB recording of a real Plustek OpticFilm
8200i making one 600 dpi scan. The Scan page replays it through the real
driver, and the driver's tests check every command against it.

Source: `06_600ppi_color.pcapng` from
https://github.com/jboneng/pyopticfilm_captures, licensed GPL-3.0-or-later.

Changed 2027-01-02: reduced to the USB transfers the driver needs (repeated
status reads and register dumps are dropped; commands and bulk data are
complete), then gzipped. Layout: header length as a little-endian 32-bit
number, a JSON header with the transfers in order, then the bulk bytes.
