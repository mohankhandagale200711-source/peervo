import { useNavigate } from 'react-router-dom';
import CodePlaygroundModal from '../components/CodePlaygroundModal';

export default function CodePlayground() {
  const navigate = useNavigate();

  return (
    <CodePlaygroundModal
      activeChat={null}
      isOpen
      onClose={() => navigate(-1)}
    />
  );
}
