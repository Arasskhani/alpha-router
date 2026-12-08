#[cfg(windows)]
pub fn screenshot_primary_canvas(max_side: u32) -> Result<(u32, u32, String), String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use image::imageops::FilterType;
    use std::mem::size_of;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

    unsafe {
        let w = GetSystemMetrics(SM_CXSCREEN) as i32;
        let h = GetSystemMetrics(SM_CYSCREEN) as i32;
        let hwnd = HWND(std::ptr::null_mut());
        let hdc_screen = GetDC(hwnd);
        if hdc_screen.is_invalid() {
            return Err("GetDC failed".into());
        }
        let hdc_mem = CreateCompatibleDC(hdc_screen);
        let hbm = CreateCompatibleBitmap(hdc_screen, w, h);
        let old = SelectObject(hdc_mem, hbm);
        let _ = BitBlt(hdc_mem, 0, 0, w, h, hdc_screen, 0, 0, SRCCOPY);
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let stride = (w * 4) as usize;
        let mut buf = vec![0u8; stride * h as usize];
        GetDIBits(
            hdc_mem,
            hbm,
            0,
            h as u32,
            Some(buf.as_mut_ptr() as _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        SelectObject(hdc_mem, old);
        let _ = DeleteObject(hbm);
        let _ = DeleteDC(hdc_mem);
        let _ = ReleaseDC(hwnd, hdc_screen);
        let mut rgba = Vec::with_capacity((w * h * 4) as usize);
        for chunk in buf.chunks_exact(4) {
            rgba.push(chunk[2]);
            rgba.push(chunk[1]);
            rgba.push(chunk[0]);
            rgba.push(255);
        }
        let mut img = image::RgbaImage::from_raw(w as u32, h as u32, rgba)
            .ok_or_else(|| "image buffer".to_string())?;
        let (cw, ch) = (img.width(), img.height());
        let scale = if cw.max(ch) > max_side {
            max_side as f32 / cw.max(ch) as f32
        } else {
            1.0
        };
        let nw = (cw as f32 * scale).round().max(1.0) as u32;
        let nh = (ch as f32 * scale).round().max(1.0) as u32;
        if nw != cw || nh != ch {
            img = image::imageops::resize(&img, nw, nh, FilterType::Triangle);
        }
        let mut bytes = Vec::new();
        let mut cursor = std::io::Cursor::new(&mut bytes);
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut cursor, image::ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        let data_url = format!("data:image/png;base64,{}", STANDARD.encode(bytes));
        Ok((nw, nh, data_url))
    }
}

#[cfg(not(windows))]
pub fn screenshot_primary_canvas(_max_side: u32) -> Result<(u32, u32, String), String> {
    Err("screenshot only supported on Windows".into())
}