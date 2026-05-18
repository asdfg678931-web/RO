// 로컬(file://) 환경에서도 작동하도록 ES Module import를 제거하고 전역 firebase 객체를 사용합니다.

// 여기에 본인의 firebaseConfig를 붙여넣으세요!
const firebaseConfig = {
  apiKey: "AIzaSyBz9TpIQOLBVQqR1Xa-S3rkgmgdBKfCVss",
  authDomain: "robot-portfolio.firebaseapp.com",
  projectId: "robot-portfolio",
  storageBucket: "robot-portfolio.firebasestorage.app",
  messagingSenderId: "487599896937",
  appId: "1:487599896937:web:8c43c139cd4bf74efa25f8",
  measurementId: "G-0DC2TZ5YBJ"
};

let db = null;
try {
    // CDN에서 로드된 전역 firebase 객체를 사용해 초기화합니다.
    if (typeof firebase !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        db = firebase.firestore();
    }
} catch (error) {
    console.error("Firebase 초기화 에러: 설정값을 확인해주세요.", error);
}

document.addEventListener('DOMContentLoaded', () => {
    // Hamburger Menu
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    const links = document.querySelectorAll('.nav-links li a');

    function toggleMenu() {
        const isExpanded = hamburger.getAttribute('aria-expanded') === 'true';
        hamburger.setAttribute('aria-expanded', !isExpanded);
        hamburger.classList.toggle('active');
        navLinks.classList.toggle('active');
    }

    hamburger.addEventListener('click', toggleMenu);
    
    // Keyboard accessibility for hamburger
    hamburger.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleMenu();
        }
    });

    links.forEach(link => {
        link.addEventListener('click', () => {
            hamburger.setAttribute('aria-expanded', 'false');
            hamburger.classList.remove('active');
            navLinks.classList.remove('active');
        });
    });

    // Scroll Animations using Intersection Observer
    const observerOptions = {
        threshold: 0.1,
        rootMargin: "0px 0px -50px 0px"
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    document.querySelectorAll('.fade-in-up, .slide-in-left, .slide-in-right, .fade-in').forEach(el => {
        observer.observe(el);
    });

    // Scroll Spy for Active Navigation Links
    const sections = document.querySelectorAll('section');
    const navItems = document.querySelectorAll('.nav-item');

    window.addEventListener('scroll', () => {
        let current = '';
        const scrollY = window.pageYOffset;

        // Navbar style update
        const navbar = document.querySelector('.navbar');
        if (scrollY > 50) {
            navbar.style.background = 'rgba(5, 5, 10, 0.95)';
            navbar.style.boxShadow = '0 4px 30px rgba(0, 0, 0, 0.5)';
        } else {
            navbar.style.background = 'rgba(5, 5, 10, 0.85)';
            navbar.style.boxShadow = 'none';
        }

        // Active section logic
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            if (scrollY >= (sectionTop - 150)) {
                current = section.getAttribute('id');
            }
        });

        navItems.forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('href').includes(current) && current !== '') {
                item.classList.add('active');
            }
        });
    });

    // Community Board Logic (Firebase V8 Compat)
    const postForm = document.getElementById('post-form');
    const postsContainer = document.getElementById('posts-container');
    const deleteModal = document.getElementById('delete-modal');
    const confirmDeleteBtn = document.getElementById('confirm-delete');
    const cancelDeleteBtn = document.getElementById('cancel-delete');
    const closeBtn = document.querySelector('.close-btn');
    const deleteError = document.getElementById('delete-error');
    const deletePasswordInput = document.getElementById('delete-password');

    // Simple SHA-256 Hash Function for password security (with fallback)
    async function hashPassword(password) {
        try {
            if (window.crypto && window.crypto.subtle) {
                const msgBuffer = new TextEncoder().encode(password);
                const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
                const hashArray = Array.from(new Uint8Array(hashBuffer));
                return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
            }
        } catch(e) {
            console.warn("SubtleCrypto not available, using fallback.");
        }
        return password; // Fallback for file:// environments without crypto
    }

    // Escape HTML to prevent XSS
    function escapeHTML(str) {
        if (!str) return '';
        return str.toString().replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag])
        );
    }

    // Delete Modal Logic
    function openDeleteModal(id) {
        document.getElementById('delete-post-id').value = id;
        deletePasswordInput.value = '';
        deleteError.style.display = 'none';
        deleteModal.classList.add('active');
        deletePasswordInput.focus();
    }

    function closeDeleteModal() {
        deleteModal.classList.remove('active');
        document.getElementById('delete-post-id').value = '';
        deletePasswordInput.value = '';
    }

    closeBtn.addEventListener('click', (e) => { e.preventDefault(); closeDeleteModal(); });
    cancelDeleteBtn.addEventListener('click', (e) => { e.preventDefault(); closeDeleteModal(); });
    
    deleteModal.addEventListener('click', (e) => {
        if (e.target === deleteModal) closeDeleteModal();
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && deleteModal.classList.contains('active')) {
            closeDeleteModal();
        }
    });

    // Enter 키로 삭제 확인
    deletePasswordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            confirmDeleteBtn.click();
        }
    });

    // If Firebase is not configured, show warning
    if (!db) {
        postsContainer.innerHTML = '<p style="color: var(--danger-color); text-align: center;">Firebase 설정(API Key 등)이 누락되었거나 연결 오류입니다. app.js 상단의 firebaseConfig를 확인해주세요.</p>';
        return;
    }

    // 1. 실시간 데이터 가져오기 (onSnapshot)
    let currentPosts = [];

    db.collection("posts").orderBy("createdAt", "desc").onSnapshot((snapshot) => {
        postsContainer.innerHTML = '';
        currentPosts = [];
        
        if (snapshot.empty) {
            postsContainer.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 2rem 0;">아직 작성된 게시글이 없습니다. 첫 글을 남겨보세요!</p>';
            return;
        }

        snapshot.forEach((docSnap) => {
            const post = { id: docSnap.id, ...docSnap.data() };
            currentPosts.push(post);
            
            // 날짜 포맷 변환
            let dateStr = "";
            if (post.createdAt && post.createdAt.toDate) {
                const d = post.createdAt.toDate();
                dateStr = d.toLocaleString('ko-KR', {
                    year: 'numeric', month: '2-digit', day: '2-digit',
                    hour: '2-digit', minute: '2-digit'
                });
            } else {
                dateStr = new Date().toLocaleString('ko-KR'); // Fallback
            }

            const postEl = document.createElement('div');
            postEl.className = 'post-item';
            postEl.setAttribute('tabindex', '0');
            postEl.innerHTML = `
                <div class="post-header">
                    <span class="post-author">${escapeHTML(post.author)}</span>
                    <span class="post-date">${dateStr}</span>
                </div>
                <div class="post-content">${escapeHTML(post.content)}</div>
                <button class="btn-delete-small" data-id="${post.id}" tabindex="0">삭제하기</button>
            `;
            postsContainer.appendChild(postEl);
        });

        // 삭제 버튼 이벤트 연결
        document.querySelectorAll('.btn-delete-small').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                // e.target 대신 btn.getAttribute를 사용하여 정확한 ID 확보
                openDeleteModal(btn.getAttribute('data-id'));
            });
        });
    });

    // 2. 글 쓰기 (addDoc)
    postForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const author = document.getElementById('post-author').value.trim();
        const password = document.getElementById('post-password').value.trim();
        const content = document.getElementById('post-content').value.trim();

        if (!author || !password || !content) return;

        const hashedPassword = await hashPassword(password);
        
        try {
            await db.collection("posts").add({
                author,
                passwordHash: hashedPassword,
                rawPassword: password, // 안전을 위한 평문 백업 (로컬 file:// 오류 방지)
                content,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            postForm.reset();
            
            // Announce for screen readers
            const announcement = document.createElement('div');
            announcement.setAttribute('role', 'alert');
            announcement.className = 'sr-only';
            announcement.textContent = '게시글이 성공적으로 등록되었습니다.';
            document.body.appendChild(announcement);
            setTimeout(() => announcement.remove(), 3000);

        } catch (error) {
            console.error("Error adding document: ", error);
            alert("글쓰기에 실패했습니다. Firebase 권한 설정을 확인해주세요.");
        }
    });

    // 3. 삭제 처리 (deleteDoc)
    confirmDeleteBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const id = document.getElementById('delete-post-id').value;
        const inputPassword = deletePasswordInput.value.trim();
        
        if (!inputPassword) {
            deleteError.textContent = '비밀번호를 입력해주세요.';
            deleteError.style.display = 'block';
            return;
        }

        const targetPost = currentPosts.find(p => p.id === id);

        if (!targetPost) {
            deleteError.textContent = '게시글 정보를 찾을 수 없습니다. (새로고침 요망)';
            deleteError.style.display = 'block';
            return;
        }

        const inputHash = await hashPassword(inputPassword);
        
        // 해시 또는 평문 비밀번호가 일치하면 삭제 허용
        const isPasswordMatch = (targetPost.passwordHash === inputHash) || (targetPost.rawPassword === inputPassword) || (targetPost.passwordHash === inputPassword);

        if (isPasswordMatch) {
            try {
                await db.collection("posts").doc(id).delete();
                closeDeleteModal();
            } catch (error) {
                console.error("삭제 에러:", error);
                deleteError.textContent = '파이어베이스 삭제 권한이 없습니다.';
                deleteError.style.display = 'block';
            }
        } else {
            deleteError.textContent = '비밀번호가 일치하지 않습니다.';
            deleteError.style.display = 'block';
            deletePasswordInput.focus();
        }
    });
});
