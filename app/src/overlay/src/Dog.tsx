import type { Accessory, PetMood } from '@shared/types'

/**
 * StudyPaw's pup: an original round cream puppy with floppy caramel ears,
 * a caramel patch over its right eye and a teal collar with a paw tag.
 *
 * Every part has a class so dog.css can animate it per mood
 * (the root carries data-mood). Accessory layers are always in the SVG and
 * shown with data-acc-* attributes. A `still` pup doesn't animate (thumbnails).
 */
export function Dog({ mood, accessories, still = false }: { mood: PetMood; accessories: Accessory[]; still?: boolean }) {
  const acc = (a: Accessory) => (accessories.includes(a) ? 'on' : 'off')

  return (
    <svg
      className={still ? 'dog dog-still' : 'dog'}
      data-mood={mood}
      data-acc-hat={acc('hat')}
      data-acc-scarf={acc('scarf')}
      data-acc-glasses={acc('glasses')}
      data-acc-bowtie={acc('bowtie')}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`StudyPaw pup, ${mood}`}
    >
      <g className="dog-all">
        {/* Shadow */}
        <ellipse className="dog-shadow" cx="100" cy="192" rx="52" ry="6" />

        {/* Tail (behind body) */}
        <path className="dog-tail" d="M140 160 C158 156 170 140 168 118" />

        {/* Body */}
        <g className="dog-body">
          <ellipse className="fur" cx="100" cy="156" rx="48" ry="36" />
          <ellipse className="belly" cx="100" cy="164" rx="26" ry="20" />
          <ellipse className="fur" cx="80" cy="186" rx="15" ry="9" />
          <ellipse className="fur" cx="120" cy="186" rx="15" ry="9" />
          <path className="toe" d="M76 184 v5 M84 184 v5 M116 184 v5 M124 184 v5" />
        </g>

        {/* Collar + tag */}
        <path className="collar" d="M62 132 Q100 150 138 132" />
        <circle className="tag" cx="100" cy="146" r="6" />
        <path className="tag-paw" d="M98 146.5 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0" />

        {/* Accessory: scarf (over collar) */}
        <g className="acc acc-scarf">
          <path d="M58 128 Q100 152 142 128 L144 140 Q100 166 56 140 Z" />
          <path d="M118 144 L126 178 L140 174 L132 140 Z" />
          <path className="acc-scarf-stripe" d="M122 156 L135 153 M125 166 L138 163" />
        </g>

        {/* Accessory: bowtie */}
        <g className="acc acc-bowtie">
          <path d="M100 140 L82 130 L82 150 Z" />
          <path d="M100 140 L118 130 L118 150 Z" />
          <circle cx="100" cy="140" r="5" />
        </g>

        {/* Head */}
        <g className="dog-head">
          <g className="ear ear-left">
            <path d="M54 66 C30 68 24 108 38 126 C52 124 62 102 66 78 Z" />
          </g>
          <g className="ear ear-right">
            <path d="M146 66 C170 68 176 108 162 126 C148 124 138 102 134 78 Z" />
          </g>

          <ellipse className="fur" cx="100" cy="90" rx="54" ry="46" />
          <ellipse className="patch" cx="122" cy="82" rx="19" ry="17" />
          <ellipse className="muzzle" cx="100" cy="112" rx="24" ry="17" />

          {/* Cheeks */}
          <ellipse className="cheek" cx="68" cy="108" rx="8" ry="5" />
          <ellipse className="cheek" cx="132" cy="108" rx="8" ry="5" />

          {/* Brows (hidden unless a mood shows them) */}
          <path className="brow brow-left" d="M70 70 L88 72" />
          <path className="brow brow-right" d="M112 72 L130 70" />

          {/* Open eyes */}
          <g className="eyes eyes-open">
            <g className="eye eye-left">
              <ellipse cx="80" cy="88" rx="8" ry="10" />
              <circle className="shine" cx="83" cy="84" r="3" />
            </g>
            <g className="eye eye-right">
              <ellipse cx="120" cy="88" rx="8" ry="10" />
              <circle className="shine" cx="123" cy="84" r="3" />
            </g>
          </g>
          {/* Happy eyes ^ ^ */}
          <path className="eyes eyes-happy" d="M71 91 Q80 80 89 91 M111 91 Q120 80 129 91" />
          {/* Closed (sleeping) eyes */}
          <path className="eyes eyes-closed" d="M71 89 Q80 96 89 89 M111 89 Q120 96 129 89" />

          {/* Nose */}
          <ellipse className="nose" cx="100" cy="104" rx="8" ry="6" />
          <ellipse className="shine" cx="97" cy="102" rx="2.5" ry="1.5" />

          {/* Mouths — one shown per mood */}
          <path className="mouth mouth-smile" d="M88 114 Q94 120 100 113 Q106 120 112 114" />
          <g className="mouth mouth-grin">
            <path className="mouth-fill" d="M88 114 Q100 134 112 114 Q100 118 88 114 Z" />
            <ellipse className="tongue" cx="100" cy="124" rx="6" ry="4" />
          </g>
          <path className="mouth mouth-flat" d="M91 118 L109 117" />
          <path className="mouth mouth-frown" d="M88 122 Q100 112 112 122" />
          <g className="mouth mouth-growl">
            <path className="mouth-fill" d="M84 120 Q100 110 116 120 Q100 128 84 120 Z" />
            <path className="tooth" d="M89 117 l2.5 5 l2.5 -5 Z M106 117 l2.5 5 l2.5 -5 Z" />
          </g>
          <g className="mouth mouth-bark">
            <ellipse className="mouth-fill" cx="100" cy="123" rx="11" ry="12" />
            <ellipse className="tongue" cx="100" cy="129" rx="7" ry="4.5" />
          </g>

          {/* Accessory: glasses */}
          <g className="acc acc-glasses">
            <circle cx="80" cy="88" r="14" />
            <circle cx="120" cy="88" r="14" />
            <path d="M94 87 Q100 83 106 87 M66 86 L54 80 M134 86 L146 80" />
          </g>

          {/* Accessory: party hat */}
          <g className="acc acc-hat">
            <path className="acc-hat-cone" d="M80 50 L104 6 L122 48 Q101 56 80 50 Z" />
            <path className="acc-hat-stripe" d="M88 36 L113 32 M95 22 L109 19" />
            <circle className="acc-hat-pom" cx="104" cy="6" r="6" />
          </g>
        </g>
      </g>
    </svg>
  )
}
