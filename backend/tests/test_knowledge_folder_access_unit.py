import uuid
from types import SimpleNamespace

from app.knowledge import subtree_folder_ids, visible_article_ids_with_data


def test_folder_grant_inherits_to_nested_video_without_direct_grant():
    root_id, child_id, grandchild_id, other_id = [uuid.uuid4() for _ in range(4)]
    video_id, document_id, other_video_id = [uuid.uuid4() for _ in range(3)]
    folders = [
        SimpleNamespace(id=root_id, parent_id=None),
        SimpleNamespace(id=child_id, parent_id=root_id),
        SimpleNamespace(id=grandchild_id, parent_id=child_id),
        SimpleNamespace(id=other_id, parent_id=None),
    ]
    placements = [
        SimpleNamespace(article_id=video_id, folder_id=grandchild_id),
        SimpleNamespace(article_id=document_id, folder_id=child_id),
        SimpleNamespace(article_id=other_video_id, folder_id=other_id),
    ]
    employee = SimpleNamespace(effective_role="employee", bitrix_id=123, department_ids=[])
    grant = SimpleNamespace(target_type="folder", target_id=root_id,
                            subject_type="employee", subject_id="123")

    assert visible_article_ids_with_data(employee, folders, placements, {}, []) == set()
    assert visible_article_ids_with_data(employee, folders, placements, {}, [grant]) == {video_id, document_id}
    assert subtree_folder_ids(folders, root_id) == {root_id, child_id, grandchild_id}
    assert subtree_folder_ids(folders, child_id) == {child_id, grandchild_id}
    assert subtree_folder_ids(folders, other_id) == {other_id}
