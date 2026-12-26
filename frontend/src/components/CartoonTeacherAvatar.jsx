import React from 'react'

const TEACHER_STYLES = {
  '1-2': {
    name: 'Meera Didi',
    skin: '#F1C7A8',
    hair: '#4A2C22',
    outfit: '#702C32',
    collar: '#FFF8F0',
    accent: '#DDA6A0',
    accessory: 'bun',
    glasses: false,
  },
  '3-5': {
    name: 'Rohan Sir',
    skin: '#E6B48F',
    hair: '#2E1F1B',
    outfit: '#60402F',
    collar: '#FFF8F0',
    accent: '#702C32',
    accessory: 'short',
    glasses: true,
  },
  '6-8': {
    name: 'Ananya Ma’am',
    skin: '#EDC1A0',
    hair: '#3A231C',
    outfit: '#702C32',
    collar: '#F5E6D8',
    accent: '#2563EB',
    accessory: 'shoulder',
    glasses: true,
  },
  '9-12': {
    name: 'Prof. Kulkarni',
    skin: '#DFAB86',
    hair: '#2D2422',
    outfit: '#4B2126',
    collar: '#FFFFFF',
    accent: '#D4A056',
    accessory: 'short',
    glasses: true,
  },
}

const MOOD_LABEL = {
  happy: '😊 Happy',
  thinking: '🤔 Thinking',
  explaining: '✋ Explaining',
  celebrating: '🎉 Celebrating',
  encouraging: '💛 Encouraging',
  surprised: '😲 Surprised',
}

export default function CartoonTeacherAvatar({
  ageLevel = '3-5',
  expression = 'happy',
  isSpeaking = false,
  message = '',
}) {
  const s = TEACHER_STYLES[ageLevel] || TEACHER_STYLES['3-5']
  const isCelebrating = expression === 'celebrating'
  const isThinking = expression === 'thinking'
  const isExplaining = expression === 'explaining'
  const isEncouraging = expression === 'encouraging'
  const isSurprised = expression === 'surprised'

  const eyeShiftX = isThinking ? 2.5 : 0
  const eyeShiftY = isThinking ? -1.5 : 0

  const leftBrowY = isThinking ? 76 : isSurprised ? 74 : isEncouraging ? 79 : 78
  const rightBrowY = isThinking ? 72 : isSurprised ? 74 : isEncouraging ? 79 : 78
  const browTilt = isEncouraging ? 2 : 0

  const headTransform = isEncouraging
    ? 'rotate(-4deg)'
    : isThinking
      ? 'rotate(3deg)'
      : isCelebrating
        ? 'translateY(-3px)'
        : 'rotate(0deg)'

  const renderMouth = () => {
    if (isSpeaking) {
      return (
        <ellipse
          cx="100"
          cy="118"
          rx="10"
          ry="6"
          fill="#6B2229"
          className="avatar-mouth-talk"
        />
      )
    }
    if (isCelebrating) {
      return (
        <>
          <path d="M84 114 Q100 132 116 114 Z" fill="#6B2229" />
          <path d="M88 115 Q100 121 112 115" fill="#FFFFFF" />
        </>
      )
    }
    if (isSurprised) {
      return <ellipse cx="100" cy="119" rx="6.5" ry="8" fill="#6B2229" />
    }
    if (isThinking) {
      return <path d="M92 119 Q100 116 108 119" fill="none" stroke="#60402F" strokeWidth="3" strokeLinecap="round" />
    }
    if (isEncouraging) {
      return <path d="M89 116 Q100 125 111 116" fill="none" stroke="#60402F" strokeWidth="3" strokeLinecap="round" />
    }
    return <path d="M88 115 Q100 127 112 115" fill="none" stroke="#60402F" strokeWidth="3.2" strokeLinecap="round" />
  }

  return (
    <div className="avatar-stage">
      <div className={`avatar-wrapper ${isCelebrating ? 'avatar-bounce' : isExplaining ? 'avatar-bob' : ''}`}>
        <svg viewBox="0 0 200 220" className="avatar-svg" role="img" aria-label={`${s.name} cartoon teacher feeling ${expression}`}>
          {/* Soft warm halo */}
          <circle cx="100" cy="108" r="84" fill="#F5E6D8" opacity="0.85" />

          {/* Celebration sparkles */}
          {isCelebrating && (
            <g className="avatar-sparkles">
              <text x="18" y="54" fontSize="22">⭐</text>
              <text x="160" y="52" fontSize="22">✨</text>
              <text x="26" y="138" fontSize="18">🎉</text>
              <text x="158" y="138" fontSize="18">⭐</text>
            </g>
          )}

          {/* Hair back layer */}
          {s.accessory === 'bun' && (
            <>
              <circle cx="100" cy="36" r="19" fill={s.hair} />
              <ellipse cx="100" cy="86" rx="44" ry="48" fill={s.hair} />
            </>
          )}
          {s.accessory === 'shoulder' && (
            <path d="M54 88 C52 38, 148 38, 146 88 L150 148 C134 156, 66 156, 50 148 Z" fill={s.hair} />
          )}

          {/* Shoulders / Outfit */}
          <path d="M40 218 C40 164, 68 148, 100 148 C132 148, 160 164, 160 218 Z" fill={s.outfit} />
          {/* Collar / Shirt */}
          <path d="M80 150 L100 176 L120 150 Z" fill={s.collar} />
          <path d="M77 151 L94 176 L83 184 L68 158 Z" fill={s.accent} opacity="0.9" />
          <path d="M123 151 L106 176 L117 184 L132 158 Z" fill={s.accent} opacity="0.9" />

          {/* Left Arm (resting or celebrating) */}
          <g className={isCelebrating ? 'avatar-arm-left-up' : ''}>
            <path
              d={isCelebrating ? 'M50 170 Q28 130 38 96' : 'M52 174 Q42 192 54 206'}
              fill="none"
              stroke={s.outfit}
              strokeWidth="18"
              strokeLinecap="round"
            />
            <circle cx={isCelebrating ? 38 : 54} cy={isCelebrating ? 94 : 206} r="10" fill={s.skin} />
          </g>

          {/* Right Arm (resting, explaining wave, thinking chin, or celebrating) */}
          <g className={isExplaining ? 'avatar-wave' : isCelebrating ? 'avatar-arm-right-up' : ''}>
            {isThinking ? (
              <>
                <path d="M148 172 Q154 150 118 132" fill="none" stroke={s.outfit} strokeWidth="17" strokeLinecap="round" />
                <circle cx="116" cy="131" r="9.5" fill={s.skin} />
              </>
            ) : isExplaining ? (
              <>
                <path d="M148 170 Q174 142 164 106" fill="none" stroke={s.outfit} strokeWidth="17" strokeLinecap="round" />
                <circle cx="164" cy="102" r="10.5" fill={s.skin} />
              </>
            ) : isCelebrating ? (
              <>
                <path d="M150 170 Q172 130 162 96" fill="none" stroke={s.outfit} strokeWidth="18" strokeLinecap="round" />
                <circle cx="162" cy="94" r="10" fill={s.skin} />
              </>
            ) : (
              <>
                <path d="M148 174 Q158 192 146 206" fill="none" stroke={s.outfit} strokeWidth="18" strokeLinecap="round" />
                <circle cx="146" cy="206" r="10" fill={s.skin} />
              </>
            )}
          </g>

          {/* Neck */}
          <rect x="88" y="128" width="24" height="28" rx="10" fill={s.skin} />

          {/* Head Group (tilts/bobs naturally per mood) */}
          <g style={{ transform: headTransform, transformOrigin: '100px 115px', transition: 'transform 0.35s ease' }}>
            {/* Ears */}
            <circle cx="58" cy="96" r="10" fill={s.skin} />
            <circle cx="142" cy="96" r="10" fill={s.skin} />
            <circle cx="59" cy="96" r="5" fill="#DFAB86" opacity="0.55" />
            <circle cx="141" cy="96" r="5" fill="#DFAB86" opacity="0.55" />

            {/* Face */}
            <ellipse cx="100" cy="93" rx="41" ry="44" fill={s.skin} />

            {/* Rosy Cheeks */}
            <ellipse cx="75" cy="108" rx="8" ry="4.5" fill="#DDA6A0" opacity={isCelebrating || isEncouraging ? 0.75 : 0.45} />
            <ellipse cx="125" cy="108" rx="8" ry="4.5" fill="#DDA6A0" opacity={isCelebrating || isEncouraging ? 0.75 : 0.45} />

            {/* Hair front/top */}
            <path d="M58 84 C58 46, 142 46, 142 84 C132 66, 76 64, 58 84 Z" fill={s.hair} />
            {s.accessory === 'bun' && <circle cx="100" cy="49" r="3" fill="#FFF8F0" />}
            {s.accessory === 'short' && (
              <path d="M60 79 C72 56, 128 56, 140 79 C125 68, 76 68, 60 79 Z" fill={s.hair} />
            )}

            {/* Eyebrows */}
            <path
              d={`M74 ${leftBrowY + browTilt} Q83 ${leftBrowY - 4} 92 ${leftBrowY}`}
              fill="none"
              stroke={s.hair}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d={`M108 ${rightBrowY} Q117 ${rightBrowY - 4} 126 ${rightBrowY + browTilt}`}
              fill="none"
              stroke={s.hair}
              strokeWidth="3.2"
              strokeLinecap="round"
            />

            {/* Blinking Eyes */}
            <g className="avatar-eyes">
              <ellipse cx="83" cy="93" rx="6.5" ry={isSurprised ? 8 : 7} fill="#FFFFFF" />
              <ellipse cx="117" cy="93" rx="6.5" ry={isSurprised ? 8 : 7} fill="#FFFFFF" />
              <circle cx={83 + eyeShiftX} cy={93 + eyeShiftY} r="4" fill="#2E1F1B" />
              <circle cx={117 + eyeShiftX} cy={93 + eyeShiftY} r="4" fill="#2E1F1B" />
              <circle cx={84.5 + eyeShiftX} cy={91.5 + eyeShiftY} r="1.4" fill="#FFFFFF" />
              <circle cx={118.5 + eyeShiftX} cy={91.5 + eyeShiftY} r="1.4" fill="#FFFFFF" />
            </g>

            {/* Optional Friendly Glasses */}
            {s.glasses && (
              <g fill="none" stroke="#60402F" strokeWidth="2.5">
                <circle cx="83" cy="93" r="12" />
                <circle cx="117" cy="93" r="12" />
                <line x1="95" y1="93" x2="105" y2="93" />
                <line x1="59" y1="91" x2="71" y2="92" />
                <line x1="129" y1="92" x2="141" y2="91" />
              </g>
            )}

            {/* Nose */}
            <path d="M99 98 Q96 105 101 107" fill="none" stroke="#C79272" strokeWidth="2.2" strokeLinecap="round" />

            {/* Mouth (animated while speaking!) */}
            {renderMouth()}
          </g>
        </svg>
      </div>

      {/* Speech Bubble */}
      <div className="avatar-bubble">
        <div className="avatar-bubble-head">
          <strong>{s.name}</strong>
          <span className="badge badge-blue">{MOOD_LABEL[expression] || MOOD_LABEL.happy}</span>
          {isSpeaking && <span className="badge badge-green">🔊 Speaking…</span>}
        </div>
        <p style={{ margin: '6px 0 0', lineHeight: 1.45 }}>{message}</p>
      </div>
    </div>
  )
}
