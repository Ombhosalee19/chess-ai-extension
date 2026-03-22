"""
Create simple PNG icons for the Chrome extension.
Run: python create_icons.py
"""
import struct
import zlib
import os
import math

def create_png(size, filename):
    """Create a simple purple chess king PNG icon."""
    # Create pixel data
    pixels = []
    cx, cy = size / 2, size / 2
    radius = size * 0.45
    inner_r = size * 0.15
    
    for y in range(size):
        row = []
        for x in range(size):
            dx = x - cx
            dy = y - cy
            dist = math.sqrt(dx*dx + dy*dy)
            
            # Rounded rectangle check
            rx, ry = size * 0.18, size * 0.18
            ax, ay = abs(dx), abs(dy)
            
            in_rect = (ax <= size/2 - rx or ay <= size/2 - ry) and ax < size/2 and ay < size/2
            corner_dist = math.sqrt(max(0, ax - (size/2 - rx))**2 + max(0, ay - (size/2 - ry))**2)
            in_rounded = corner_dist <= rx
            in_bg = in_rect or (ax > size/2 - rx and ay > size/2 - ry and in_rounded)
            
            if in_bg:
                # Gradient: purple to indigo
                t = (x + y) / (2 * size)
                r = int(124 + (79 - 124) * t)
                g = int(58 + (70 - 58) * t)
                b = int(237 + (229 - 237) * t)
                
                # Chess piece symbol - draw a simple king shape
                norm_x = (x - cx) / (size * 0.45)
                norm_y = (y - cy) / (size * 0.45)
                
                # King body
                in_body = abs(norm_x) < 0.25 and 0.1 < norm_y < 0.7
                # King base
                in_base = abs(norm_x) < 0.45 and 0.55 < norm_y < 0.75
                # King head
                in_head = abs(norm_x) < 0.18 and -0.6 < norm_y < 0.1
                # Cross
                in_cross_v = abs(norm_x) < 0.08 and -0.85 < norm_y < -0.35
                in_cross_h = abs(norm_x) < 0.25 and -0.65 < norm_y < -0.5
                
                if in_body or in_base or in_head or in_cross_v or in_cross_h:
                    r2, g2, b2 = 255, 255, 255
                    # Slight shadow
                    row.append((r2, g2, b2, 220))
                else:
                    row.append((r, g, b, 255))
            else:
                row.append((0, 0, 0, 0))  # Transparent
        pixels.append(row)
    
    # Write PNG
    def write_chunk(chunk_type, data):
        c = chunk_type + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    
    raw = b'\x89PNG\r\n\x1a\n'
    # IHDR
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    raw += write_chunk(b'IHDR', ihdr)
    
    # IDAT
    scanlines = b''
    for row in pixels:
        line = b'\x00'
        for px in row:
            line += bytes(px)
        scanlines += line
    
    raw += write_chunk(b'IDAT', zlib.compress(scanlines, 9))
    raw += write_chunk(b'IEND', b'')
    
    with open(filename, 'wb') as f:
        f.write(raw)

if __name__ == '__main__':
    icons_dir = os.path.join(os.path.dirname(__file__), 'icons')
    os.makedirs(icons_dir, exist_ok=True)
    
    for size in [16, 32, 48, 128]:
        filename = os.path.join(icons_dir, f'icon{size}.png')
        create_png(size, filename)
        print(f'✓ Created icon{size}.png ({size}x{size})')
    
    print('\n✅ Icons created successfully!')
