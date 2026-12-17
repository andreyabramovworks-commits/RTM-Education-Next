export default function LearnerLoading({ label = 'Загружаем раздел' }: { label?: string }) {
  return <div className="learner-loading" role="status" aria-label={label}>
    <span className="learner-loading-title" />
    <span className="learner-loading-line" />
    <span className="learner-loading-card" />
  </div>
}
