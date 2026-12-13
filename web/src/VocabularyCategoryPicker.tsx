import { vocabularyCategories, vocabularyGroups, type VocabularyCategory } from './data/vocabulary'

export function VocabularyCategoryPicker({ categories, update }: {
  categories: readonly VocabularyCategory[]
  update: (categories: VocabularyCategory[]) => void
}) {
  const summary = categories.length === 0 ? '전체'
    : categories.length === 1 ? vocabularyCategories[categories[0]] : `${categories.length}개 선택`
  return <details className="vocabulary-picker">
    <summary>단어장 카테고리 <strong>{summary}</strong></summary>
    <div className="vocabulary-picker-options" role="group" aria-label="단어장 카테고리 선택">
      <button type="button" className="action" aria-pressed={!categories.length} onClick={() => update([])}>
        전체 카테고리
      </button>
      {vocabularyGroups.map(key => <label key={key}>
        <input type="checkbox" checked={categories.includes(key)} onChange={event => update(event.target.checked
          ? [...categories, key] : categories.filter(category => category !== key))} />
        {vocabularyCategories[key]}
      </label>)}
    </div>
  </details>
}
