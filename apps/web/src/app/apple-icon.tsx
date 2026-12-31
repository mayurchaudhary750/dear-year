import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FCFBF7',
          borderRadius: 40,
        }}
      >
        <svg width="116" height="116" viewBox="0 0 18 18" fill="none">
          <path
            d="M4.5 2.75H13.5C14.0523 2.75 14.5 3.19772 14.5 3.75V15.1L9 11.95L3.5 15.1V3.75C3.5 3.19772 3.94772 2.75 4.5 2.75Z"
            fill="#1F4A38"
          />
          <circle cx="9" cy="6.6" r="1.6" fill="#F6F2EA" />
          <circle cx="13.8" cy="3.6" r="1.9" fill="#B04E32" stroke="#FCFBF7" strokeWidth="1" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
