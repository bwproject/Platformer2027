using UnityEngine;

[RequireComponent(typeof(Rigidbody2D), typeof(BoxCollider2D))]
public sealed class PlayerController : MonoBehaviour
{
    [Header("Movement")]
    [SerializeField] private float moveSpeed = 7f;
    [SerializeField] private float crouchSpeed = 3.5f;
    [SerializeField] private float jumpForce = 13f;
    [SerializeField] private float coyoteTime = 0.12f;
    [SerializeField] private float jumpBufferTime = 0.12f;
    [Header("Ground check")]
    [SerializeField] private LayerMask groundMask = ~0;

    private Rigidbody2D body;
    private BoxCollider2D box;
    private SpriteRenderer sprite;
    private Vector2 standingSize;
    private Vector2 standingOffset;
    private float coyoteCounter;
    private float jumpBufferCounter;
    private float horizontal;
    private bool crouching;

    private void Awake()
    {
        body = GetComponent<Rigidbody2D>();
        box = GetComponent<BoxCollider2D>();
        sprite = GetComponent<SpriteRenderer>();
        standingSize = box.size;
        standingOffset = box.offset;
    }

    private void Update()
    {
        horizontal = Input.GetAxisRaw("Horizontal");
        crouching = Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow) ||
                    Input.GetKey(KeyCode.LeftControl);

        bool grounded = IsGrounded();
        coyoteCounter = grounded ? coyoteTime : coyoteCounter - Time.deltaTime;
        jumpBufferCounter = (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.W) ||
                             Input.GetKeyDown(KeyCode.UpArrow))
            ? jumpBufferTime : jumpBufferCounter - Time.deltaTime;

        if (jumpBufferCounter > 0f && coyoteCounter > 0f && !crouching)
        {
            body.linearVelocity = new Vector2(body.linearVelocity.x, jumpForce);
            jumpBufferCounter = 0f;
            coyoteCounter = 0f;
        }

        if ((Input.GetKeyUp(KeyCode.Space) || Input.GetKeyUp(KeyCode.W) ||
             Input.GetKeyUp(KeyCode.UpArrow)) && body.linearVelocity.y > 0f)
        {
            body.linearVelocity = new Vector2(body.linearVelocity.x, body.linearVelocity.y * 0.55f);
        }

        UpdateCrouch();
        if (sprite != null && Mathf.Abs(horizontal) > 0.01f)
            sprite.flipX = horizontal < 0f;
    }

    private void FixedUpdate()
    {
        float speed = crouching ? crouchSpeed : moveSpeed;
        body.linearVelocity = new Vector2(horizontal * speed, body.linearVelocity.y);
    }

    private bool IsGrounded()
    {
        Bounds bounds = box.bounds;
        // Keep the probe fully below the player's collider so it cannot detect itself.
        Vector2 origin = new Vector2(bounds.center.x, bounds.min.y - 0.06f);
        return Physics2D.OverlapBox(origin, new Vector2(bounds.size.x * 0.85f, 0.08f),
            0f, groundMask) != null;
    }

    private void UpdateCrouch()
    {
        if (crouching)
        {
            box.size = new Vector2(standingSize.x, standingSize.y * 0.58f);
            box.offset = new Vector2(standingOffset.x, standingOffset.y - standingSize.y * 0.21f);
            if (sprite != null) sprite.transform.localScale = new Vector3(1f, 0.62f, 1f);
        }
        else
        {
            box.size = standingSize;
            box.offset = standingOffset;
            if (sprite != null) sprite.transform.localScale = Vector3.one;
        }
    }
}